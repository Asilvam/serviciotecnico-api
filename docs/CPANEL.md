# Servicio Técnico · Publicar la API de develop en cPanel

## Generar el ZIP para subirlo manualmente

Desde el Mac, con Node.js 22 y las dependencias instaladas, ejecuta en Terminal o WebStorm:

```bash
cd ~/Documents/Develop/serviciotecnico-api
git status -sb
node -v
```

Comprueba que estés en `develop` y que Node indique `v22.x`. Si usas nvm, puedes activar esa versión con `nvm use 22`.

```bash
npm run package:cpanel && open releases
```

Al terminar se abre Finder. **Sube el ZIP cuyo nombre aparece en la última línea de la terminal**. Si tienes cambios sin commit, el nombre termina en `-local.zip`. El hash identifica el commit base. Para probar estos cambios, usa el archivo con sufijo `-local` recién generado. El comando compila y verifica el ZIP sin subirlo al servidor.

Para continuar, ve al [paso 3](#3-respaldar-y-subir-desde-cpanel).

## Entorno de pruebas

Esta guía actualiza la aplicación de pruebas **ya instalada**. El ZIP se genera desde los archivos locales de la API. Puedes publicar un commit antes de hacer push. Un push a GitHub por sí solo no ejecuta este procedimiento manual.

| Dato | Valor |
|---|---|
| Repositorio en el Mac | `~/Documents/Develop/serviciotecnico-api` |
| Rama | `develop` |
| Carpeta privada en cPanel | `/home/luzinter/apps/serviciotecnico-api` |
| Aplicación en Setup Node.js App | `luzinterior.org/api-st-v2` |
| Entorno | Node.js 22.x · Production · inicio `app.js` |
| Prefijo existente en cPanel | `API_PREFIX=api-st-v2` |

**Alcance.** No hay que crear otra aplicación, cambiar DNS, modificar Heroku, publicar el frontend ni reinstalar el agente. Si solo cambió el frontend o el agente, omite este procedimiento.

## 1. Confirmar qué vas a publicar

En Terminal del Mac, ejecuta estos comandos desde el repositorio de la API.

```bash
cd ~/Documents/Develop/serviciotecnico-api
git status --short --branch
git log -1 --oneline
node --version
```

- Confirma que estás en `develop` y que el último commit es el que quieres publicar. Si estás en otra rama, revisa primero los cambios pendientes y cambia con `git switch develop` cuando corresponda.
- Si hay archivos modificados o nuevos, revisa qué incluyen antes de empaquetar. Para poder reconstruir exactamente la versión, parte de un commit limpio.
- Usa Node.js 22, Git, zip y unzip. Si usas nvm, puedes seleccionar Node con `nvm use 22`. Si faltan dependencias locales o cambió el archivo de bloqueo, ejecuta `npm ci` en el Mac.
- Revisa si el cambio requiere nuevas variables o migraciones. Si es así, planifícalas por separado antes de publicar. Esta guía conserva el entorno y los datos existentes.

## 2. Validar y generar el ZIP

Ejecuta cada línea solo si la anterior terminó correctamente.

```bash
./node_modules/.bin/eslint "src/**/*.ts" "test/**/*.ts"
npm test -- --runInBand
npm run package:cpanel
```

El primer comando revisa sin modificar el código. El script `npm run lint` del proyecto aplica correcciones automáticas. El comando de empaquetado ejecuta la compilación de NestJS, prepara el ZIP y verifica su integridad con `unzip`.

La última línea indica el archivo que debes subir. Por ejemplo, para el commit `05de10e` se generó este archivo.

```text
releases/serviciotecnico-api-0.0.4-05de10e.zip
```

Abre la carpeta con `open releases`. Elige el ZIP indicado por el comando. El sufijo `-local` indica cambios sin commit. Volver a empaquetar con el mismo nombre reemplaza ese ZIP local.

El ZIP contiene `app.js`, `package.json`, `package-lock.json`, el JavaScript compilado en `dist/` y `dist/device-catalog/data/catalog-priority.json`. No añadas `.env`, `node_modules`, logs ni el repositorio completo.

## 3. Respaldar y subir desde cPanel

1. En **Administrador de archivos**, abre `apps/serviciotecnico-api` dentro de la carpeta personal. Verifica que veas `app.js`, `dist` y `package.json`. Evita `public_html`.
2. Identifica y conserva el ZIP que corresponde a la versión en ejecución. Si no sabes cuál es, selecciona únicamente `app.js`, `package.json`, `package-lock.json` y `dist`, pulsa **Comprimir** y guarda un ZIP de respaldo fechado en la carpeta privada. Comprueba que el respaldo se pueda abrir.
3. Pulsa **Cargar → Seleccionar archivo**. Elige el ZIP nuevo del paso 2 y espera el **100 %**. Vuelve al administrador y pulsa **Actualizar**.
4. Selecciona el ZIP nuevo y pulsa **Extraer**. Confirma como destino `/apps/serviciotecnico-api` en el diálogo relativo a la carpeta personal. Debe quedar un solo nivel de `dist` junto a `app.js`.
5. Revisa el resultado de extracción. Si hay errores, detente y comprueba el respaldo antes de reiniciar.

**Si se retiraron módulos o se renombraron archivos**, la extracción encima de la versión anterior puede dejar archivos antiguos. En ese caso, con el ZIP ya cargado y el respaldo listo, detén solo la aplicación de pruebas, renombra el `dist` anterior a `dist-respaldo-<commit-anterior>` antes de extraer y vuelve a iniciar la aplicación en el paso 4.

Conserva el `.env` privado, las variables del panel, `.htaccess`, la configuración de Passenger y el enlace `node_modules`. Nunca reemplaces toda la carpeta de la aplicación.

## 4. Instalar dependencias y reiniciar

1. En **Software → Setup Node.js App**, edita la fila **luzinterior.org/api-st-v2**. Comprueba la raíz y el archivo de inicio de la tabla inicial.
2. Pulsa **Ejecutar NPM Install**. Es especialmente importante si cambió `package.json` o `package-lock.json`. Espera el mensaje **NPM Install completed successfully**. Si falla, revisa el error antes de continuar.
3. Pulsa **Reiniciar** una vez, o **Iniciar** si la detuviste. Comprueba que figure activa. No uses **Destruir**.

## 5. Comprobar la publicación

| Comprobación | Resultado esperado |
|---|---|
| [Salud](https://luzinterior.org/api-st-v2/health) | HTTP 200 |
| [Preview de develop](https://develop.serviciotecnico-front.pages.dev) | Las solicitudes de la API van a cPanel y el navegador permite el origen |

Un HTTP 200 en `/health` confirma que la API responde. Para comprobar el despliegue, coteja el commit con el nombre del ZIP extraído y verifica un cambio observable de esa versión mediante una consulta de solo lectura desde el preview. Si el cambio es interno, deja constancia de que no pudiste confirmar la versión por su comportamiento. Registra la fecha, el commit, el ZIP publicado, el respaldo y los resultados.

### Verificar CORS sin enviar credenciales

```bash
curl -sS -i -X OPTIONS 'https://luzinterior.org/api-st-v2/auth/login' \
  -H 'Origin: https://develop.serviciotecnico-front.pages.dev' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type'
```

Espera HTTP 204 o 200 y que `Access-Control-Allow-Origin` coincida con el origen del preview. Para un preview distinto usa su origen exacto. Esta prueba no inicia sesión.

### Verificar WebSocket sin conectar el agente ni imprimir

Desde Terminal con Node.js 22 actualizado y WebSocket global disponible, ejecuta lo siguiente.

```bash
node <<'JS'
const socket = new WebSocket('wss://luzinterior.org/api-st-v2/socket.io/?EIO=4&transport=websocket');
const timer = setTimeout(() => finish(false), 10000);
function finish(ok) {
  clearTimeout(timer);
  console.log(ok ? 'Engine.IO disponible' : 'No se pudo validar Engine.IO');
  process.exit(ok ? 0 : 1);
}
socket.onmessage = ({ data }) => finish(String(data).startsWith('0{'));
socket.onerror = () => finish(false);
JS
```

La prueba valida la apertura del transporte. La autenticación del agente y la impresión física requieren pruebas independientes. No uses el token real ni envíes órdenes de impresión en esta revisión.

## 6. Si algo falla

| Síntoma | Qué revisar primero |
|---|---|
| 404 | Comprueba `/api-st-v2/health` y el prefijo. La raíz por sí sola puede devolver 404. |
| 500, 503 o fallo de arranque | Revisa las últimas líneas de `stderr.log` en la raíz privada, la instalación de dependencias, Node 22, `app.js` y `dist/main.js`. |
| El preview queda bloqueado por CORS | Compara el origen exacto del navegador con los orígenes permitidos en cPanel. |
| HTTP funciona y WebSocket falla | Comprueba la ruta `/api-st-v2/socket.io` y el soporte de WebSocket del hosting. |

No compartas logs sin ocultar credenciales, tokens y datos personales.

### Volver a la versión anterior

1. Detén únicamente la aplicación de pruebas y conserva el ZIP fallido para diagnóstico.
2. Renombra el `dist` de la versión fallida y extrae el ZIP de respaldo en la misma raíz privada. Verifica que se restauraron también `app.js` y ambos archivos de dependencias.
3. Ejecuta **NPM Install** con los archivos restaurados e inicia la aplicación.
4. Repite las verificaciones del paso 5 y registra qué versión quedó activa. Restaurar el código no revierte cambios de base de datos.

## Referencias del repositorio

- `docs/CPANEL.md` contiene la configuración del entorno.
- `package.json` define el comando `package:cpanel`.
- `scripts/package-cpanel.cjs` determina el nombre y contenido del ZIP.

## Configuración de referencia para la instalación inicial

Mantén el código fuera de la raíz pública. Configura `NODE_ENV=production`, `MONGODB_URI`, `MONGODB_DB`, `JWT_SECRET`, `PRINT_TOKEN` y `CORS_ORIGINS` con valores exclusivos de pruebas en el panel o en un `.env` privado con permisos `0600`. Conserva el entorno existente al actualizar.

Para Socket.IO usa el origen `https://luzinterior.org`, la ruta `/api-st-v2/socket.io` y el namespace `/`. En Heroku conserva el Procfile y omite `API_PREFIX` para servir desde la raíz con `/socket.io`. Antes de una migración verifica autenticación, catálogo, órdenes y reconexión con un agente de prueba.
