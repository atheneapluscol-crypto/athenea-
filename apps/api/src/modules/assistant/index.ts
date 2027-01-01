import { timingSafeEqual } from 'node:crypto';
import { PassThrough } from 'node:stream';
import { BadRequestException, Body, CanActivate, Controller, Get, Header, HttpCode, Inject, Injectable, Module, NotFoundException, Param, PayloadTooLargeException, Post, Query, Req as Request, StreamableFile, UseGuards, type ExecutionContext } from '@nestjs/common';
import { BotAnswer, BotMessage, ChatInput, storable, SupplyDecision, SupplyQuery, SupplyUndo, type ChatPiece, type SessionUser } from '@athenea/contracts';
import { z } from 'zod';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { Access, CurrentUser, uuid, zod, type Req } from '../../platform/http.js';
import { sha256 } from '../../platform/text.js';
import { CatalogModule } from '../catalog/index.js';
import { ImportsModule } from '../imports/index.js';
import { BotService } from './bot.service.js';
import { ChatService } from './chat.service.js';
import { SupplyService } from './supply.service.js';
import { TalkService } from './talk.service.js';

@Controller('admin/assistant') @Access('admin')
class AssistantController {
  constructor(private readonly supply: SupplyService) {}
  @Get() overview() { return this.supply.overview(); }
  @Get('changes') changes(@Query(zod(SupplyQuery)) query: z.output<typeof SupplyQuery>) { return this.supply.changes(query); }
  @Post('decisions') @HttpCode(200) decide(@Body(zod(SupplyDecision)) body: z.output<typeof SupplyDecision>, @CurrentUser() user: SessionUser) { return this.supply.decide(body, user.name); }
  @Post('undo') @HttpCode(200) undo(@Body(zod(SupplyUndo)) { batch }: z.output<typeof SupplyUndo>, @CurrentUser() user: SessionUser) { return this.supply.undo(batch, user.name); }
}

/** La conversación de quien está en el panel. Cada uno ve solo la suya. */
@Controller('admin/assistant/talk') @Access('admin')
class TalkController {
  constructor(private readonly talk: TalkService, private readonly chat: ChatService) {}
  @Get() list(@CurrentUser() user: SessionUser) { return this.talk.list(user.id); }
  /** Para el bot. Su respuesta llega después, sola. */
  @Post() @HttpCode(202) async say(@Body(zod(ChatInput)) body: z.output<typeof ChatInput>, @CurrentUser() user: SessionUser) { await this.talk.say(user, body); }
  /** Para la inteligencia artificial: un renglón por pedazo, a medida que va contestando. */
  // Que nadie en el camino junte la respuesta para mandarla de una sola vez
  @Post('ask') @HttpCode(200) @Header('cache-control', 'no-store, no-transform') @Header('x-accel-buffering', 'no')
  async ask(@Body(zod(ChatInput)) { text }: z.output<typeof ChatInput>, @CurrentUser() user: SessionUser) {
    await this.chat.allow();
    await this.talk.add(user.id, 'me', { text });
    const out = new PassThrough(), gone = new AbortController();
    // Si cierran la ventana a mitad de la respuesta, no se sigue preguntando
    out.once('close', () => gone.abort());
    void this.chat.reply(user, (piece: ChatPiece) => { if (!gone.signal.aborted) out.write(`${JSON.stringify(piece)}\n`); }, gone.signal).finally(() => out.end());
    return new StreamableFile(out, { type: 'application/x-ndjson; charset=utf-8' });
  }
  @Post('restart') @HttpCode(204) restart(@CurrentUser() user: SessionUser) { return this.talk.restart(user.id); }
  @Get(':id/file') async file(@Param('id', uuid) id: string, @CurrentUser() user: SessionUser) {
    const { file, content } = await this.talk.file(user.id, id);
    return new StreamableFile(content, { type: file.name.endsWith('.csv') ? 'text/csv; charset=utf-8' : 'application/octet-stream', disposition: `attachment; filename="hoja.csv"; filename*=UTF-8''${encodeURIComponent(file.name)}` });
  }
  @Post(':id/compare') @HttpCode(200) compare(@Param('id', uuid) id: string, @CurrentUser() user: SessionUser) { return this.talk.compare(user, id); }
  @Post(':id/import') @HttpCode(200) toImport(@Param('id', uuid) id: string, @CurrentUser() user: SessionUser) { return this.talk.toImport(user, id); }
}

/** Sin la llave, estas direcciones responden igual que una que no existe. */
@Injectable()
class BotGuard implements CanActivate {
  constructor(@Inject(CONFIG) private readonly config: ConfigValues) {}
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Req>(), key = req.headers['x-bot-key'];
    if (!this.config.BOT_KEY || typeof key !== 'string' || !timingSafeEqual(Buffer.from(sha256(key)), Buffer.from(sha256(this.config.BOT_KEY)))) throw new NotFoundException(`Cannot ${req.method} ${req.url}`);
    return true;
  }
}

/** Con la lista van los códigos que Dropi ya no publica y de cuándo es el dato más viejo. Caben los de una página mucho más grande. */
const WITH_LIST = { limits: { fields: 4, fieldSize: 4 * 1024 * 1024 } };
const Beside = z.object({ retirados: z.string().default('[]').transform((v, ctx) => { try { return JSON.parse(v) as unknown; } catch { ctx.addIssue('No se entiende'); return z.NEVER; } }).pipe(z.array(z.string().max(80)).max(200_000)), visto: z.literal('').transform(() => null).or(z.coerce.date()).nullable().default(null) });

/** La puerta del bot: pregunta qué hay en la página, deja la lista de Dropi, cuenta qué le respondieron y le contesta a quien le escribió desde el panel. Nada más. */
@Controller('bot') @Access('public') @UseGuards(BotGuard)
class BotController {
  constructor(private readonly supply: SupplyService, private readonly talk: TalkService) {}
  @Get('catalogo') catalog() { return this.supply.skus(); }
  @Post('lista') @HttpCode(200)
  async list(@Request() req: Req) {
    const file = req.isMultipart() ? await req.file(WITH_LIST).catch(() => undefined) : undefined;
    if (!file) throw new BadRequestException('Falta el archivo de la lista');
    const name = SupplyService.file(storable(file.filename)), content = await file.toBuffer();
    if (file.file.truncated) throw new PayloadTooLargeException('La lista pesa demasiado');
    const beside = Beside.safeParse(Object.fromEntries(Object.entries(file.fields).flatMap(([key, part]) => (part && !Array.isArray(part) && part.type === 'field' ? [[key, part.value]] : []))));
    if (!beside.success) throw new BadRequestException('Lo que acompaña a la lista no se entiende');
    return this.supply.receive(content, name, beside.data.retirados, beside.data.visto);
  }
  @Post('respuesta') @HttpCode(200) answer(@Body(zod(BotAnswer)) { report, approve, by, de }: z.output<typeof BotAnswer>) { return this.supply.answer(report, approve, by, de); }
  @Post('mensaje') @HttpCode(200) hear(@Body(zod(BotMessage)) body: z.output<typeof BotMessage>) { return this.talk.hear(body); }
}

@Module({ imports: [CatalogModule, ImportsModule], controllers: [AssistantController, TalkController, BotController], providers: [SupplyService, BotService, TalkService, ChatService, BotGuard] })
export class AssistantModule {}
