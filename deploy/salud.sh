#!/bin/sh
# Un proceso trabado sigue "encendido" y Docker no lo reinicia. A la cuarta vez seguida sin contestar, se cierra
# y Docker lo levanta de nuevo.
count=/tmp/sin-respuesta
if wget -q -T 4 -O /dev/null "$1"; then echo 0 > "$count"; exit 0; fi
n=$(( $(cat "$count" 2>/dev/null || echo 0) + 1 ))
echo "$n" > "$count"
# Por el nombre no se puede: Next se lo cambia. -1 son todos los de este contenedor, que solo tiene ese
if [ "$n" -ge 4 ]; then echo 0 > "$count"; kill -9 -1; fi
exit 1
