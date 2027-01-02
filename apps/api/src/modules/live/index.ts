import { randomUUID } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { Inject, Injectable, Module, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { LiveInput, type LiveOutput, type LivePeer, type SessionUser } from '@athenea/contracts';
import { WebSocket, WebSocketServer } from 'ws';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { LiveBus, type LiveNews } from '../../platform/live-bus.js';
import { AuthService, IdentityModule, SESSION_COOKIE } from '../identity/index.js';

export const LIVE_PATH = '/admin/live';
/** Cada tanto se comprueba que sigan ahí, que su sesión siga abierta, y se repite quiénes son: lo que se haya perdido se corrige solo. */
const PULSE_MS = 20_000, FORGET_MS = 3 * PULSE_MS;
/** Un cursor manda unos 20 por segundo. Lo que pase de esto se ignora. */
const MOST_PER_SECOND = 60, MOST_CONNECTIONS = 300, MOST_PER_PERSON = 12, MOST_ENTERING = 50;
/** Los avisos de quiénes están se juntan: si entran o se mueven varios a la vez, sale uno solo. */
const GATHER_MS = 40;

/** Su foto, en la dirección donde la ven los demás. */
const shared = ({ id, photo }: SessionUser) => photo && photo.replace('/auth/photo', `/admin/people/${id}/photo`);

interface Seat { socket: WebSocket; token: string; peer: LivePeer; alive: boolean; spent: number }

/** Quién más está en el panel y por dónde anda. Todo vive en memoria: no se guarda nada de por dónde se movió nadie. */
@Injectable()
export class LiveGateway implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly server = new WebSocketServer({ noServer: true, maxPayload: 2_048, clientTracking: false, perMessageDeflate: false });
  private readonly seats = new Map<string, Seat>();
  /** Los de las demás copias de la API. */
  private readonly others = new Map<string, { peers: LivePeer[]; at: number }>();
  private timers: NodeJS.Timeout[] = [];
  private http?: Server;
  private entering = 0;
  private telling?: NodeJS.Timeout;

  constructor(private readonly adapter: HttpAdapterHost, private readonly auth: AuthService, private readonly bus: LiveBus, @Inject(CONFIG) private readonly config: ConfigValues) {}

  onApplicationBootstrap() {
    this.http = this.adapter.httpAdapter.getHttpServer() as Server;
    this.http.on('upgrade', this.enter);
    this.bus.on(this.hear);
    this.bus.emit({ t: 'roster' });
    this.timers = [setInterval(() => void this.pulse(), PULSE_MS), setInterval(() => { for (const seat of this.seats.values()) seat.spent = 0; }, 1_000)];
  }
  onModuleDestroy() {
    this.http?.off('upgrade', this.enter);
    for (const timer of this.timers) clearInterval(timer);
    clearTimeout(this.telling);
    // Se está cambiando esta copia por otra: quien estaba aquí vuelve a entrar por la que quede
    const all = [...this.seats.values()]; this.seats.clear();
    this.bus.emit({ t: 'roster', peers: [] });
    for (const { socket } of all) socket.close(1012);
  }

  /** Las mismas barreras que el resto del panel: su dominio, su origen y una sesión abierta. */
  private readonly enter = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const refuse = (status: string) => { socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); };
    socket.on('error', () => socket.destroy());
    const { host, origin, cookie = '' } = req.headers, panel = this.config.PANEL_URL;
    if (req.url?.split('?')[0] !== LIVE_PATH || (panel && host !== panel.host)) return refuse('404 Not Found');
    if (!origin || !(panel ? [panel.origin] : this.config.WEB_ORIGINS).includes(origin)) return refuse('403 Forbidden');
    const token = cookie.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
    if (!token) return refuse('401 Unauthorized');
    // Una sesión inventada también cuesta una consulta: con el cupo lleno ni se mira
    if (this.entering >= MOST_ENTERING || this.seats.size >= MOST_CONNECTIONS) return refuse('429 Too Many Requests');
    this.entering++;
    void (async () => {
      const user = await this.auth.resolve(token);
      if (!user) return refuse('401 Unauthorized');
      if (this.seats.size >= MOST_CONNECTIONS || [...this.seats.values()].filter((s) => s.peer.id === user.id).length >= MOST_PER_PERSON) return refuse('429 Too Many Requests');
      this.server.handleUpgrade(req, socket, head, (ws) => this.sit(ws, token, {
        conn: randomUUID(), id: user.id, name: user.name, color: user.color, photo: shared(user), path: '', title: '', field: null, away: true,
      }));
    })().catch(() => refuse('503 Service Unavailable')).finally(() => { this.entering--; });
  };

  private sit(socket: WebSocket, token: string, peer: LivePeer) {
    const seat: Seat = { socket, token, peer, alive: true, spent: 0 };
    this.seats.set(peer.conn, seat);
    socket.on('error', () => socket.terminate());
    socket.on('pong', () => { seat.alive = true; });
    socket.on('close', () => { if (this.seats.delete(peer.conn)) this.tell(); });
    socket.on('message', (data) => {
      if (++seat.spent > MOST_PER_SECOND) return;
      let input;
      try { input = LiveInput.safeParse(JSON.parse(String(data))); } catch { return; }
      if (!input.success) return;
      if (input.data.t === 'here') { const { t: _, ...here } = input.data; Object.assign(peer, here); this.tell(); }
      // Sin nadie más en esa pantalla, el cursor no sale de aquí
      else if (peer.path && this.everyone().some((p) => p.conn !== peer.conn && p.path === peer.path)) this.bus.emit({ ...input.data, conn: peer.conn, path: peer.path });
    });
    this.send(seat, { t: 'hello', conn: peer.conn });
    this.tell();
  }

  private everyone() { return [...[...this.seats.values()].map((s) => s.peer), ...[...this.others.values()].flatMap((o) => o.peers)]; }
  private send({ socket }: Seat, message: LiveOutput) {
    // A quien recibe a cuentagotas no se le amontona: el siguiente aviso, de cursores o de quiénes están, trae lo último
    const replaceable = message.t === 'move' || message.t === 'people';
    if (socket.readyState === WebSocket.OPEN && (!replaceable || socket.bufferedAmount < 65_536)) socket.send(JSON.stringify(message));
  }
  private tell() { this.telling ??= setTimeout(() => { this.telling = undefined; this.bus.emit({ t: 'roster', peers: [...this.seats.values()].map((s) => s.peer) }); }, GATHER_MS); }

  private readonly hear = (news: LiveNews, from: string) => {
    const mine = from === this.bus.self;
    if (news.t === 'roster') {
      if (!news.peers) { if (!mine) this.tell(); return; }
      if (!mine) { if (news.peers.length) this.others.set(from, { peers: news.peers, at: Date.now() }); else this.others.delete(from); }
      const people = this.everyone().filter((p) => p.path);
      for (const seat of this.seats.values()) this.send(seat, { t: 'people', people });
    } else if (news.t === 'move') {
      const { path, ...move } = news;
      for (const seat of this.seats.values()) if (seat.peer.path === path && seat.peer.conn !== news.conn && !seat.peer.away) this.send(seat, move);
    } else if (news.t === 'changed') {
      for (const seat of this.seats.values()) if (seat.peer.conn !== news.conn) this.send(seat, news);
    } else if (news.t === 'support') {
      for (const seat of this.seats.values()) this.send(seat, news);
    } else for (const seat of this.seats.values()) if (seat.peer.id === news.userId) { if (news.t === 'said') this.send(seat, { t: 'said' }); else void this.check(seat); }
  };

  /** Si su sesión ya no vale, se va ya. Si la acaba de renovar, vuelve a entrar con la nueva. */
  private async check(seat: Seat) {
    const user = await this.auth.resolve(seat.token).catch(() => null);
    // `null`: la base no contestó. Eso no es motivo para sacar a nadie
    if (user === undefined) seat.socket.close(4401);
    else if (user && (user.name !== seat.peer.name || shared(user) !== seat.peer.photo)) { Object.assign(seat.peer, { name: user.name, photo: shared(user) }); this.tell(); }
  }

  private async pulse() {
    for (const [copy, { at }] of this.others) if (Date.now() - at > FORGET_MS) this.others.delete(copy);
    for (const seat of this.seats.values()) {
      if (!seat.alive) { seat.socket.terminate(); continue; }
      seat.alive = false; seat.socket.ping();
      await this.check(seat);
    }
    if (this.seats.size) this.tell();
  }
}

@Module({ imports: [IdentityModule], providers: [LiveGateway] })
export class LiveModule {}
