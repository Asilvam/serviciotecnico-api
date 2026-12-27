# API de pruebas en cPanel

Desde la raíz de la API en macOS o Linux, con Node.js 22, dependencias instaladas, Git, zip y unzip, ejecutar `npm run package:cpanel`. El ZIP queda en releases/. Una nueva compilación de la misma versión local reemplaza ese archivo. El sufijo -local identifica cambios sin commit.

1. Servir la API desde un dominio de pruebas con certificado válido y mantener api-st.serviciosasm.cl en Heroku.
2. En Setup Node.js App elegir Node.js 22, Production, raíz privada apps/serviciotecnico-api, URL de pruebas y archivo de inicio app.js. Mantener la raíz pública separada del código.
3. Extraer el ZIP en la raíz privada. Conservar las directivas de Passenger y los archivos .htaccess. Respaldar la versión anterior antes de actualizar.
4. Configurar NODE_ENV=production, MONGODB_URI y MONGODB_DB de prueba, JWT_SECRET, PRINT_TOKEN y TRACKING_SECRET exclusivos de prueba, CORS_ORIGINS y PUBLIC_TRACKING_BASE_URL de prueba. Usar variables del panel o un .env privado con permisos 0600. Nunca incluirlo en el ZIP. No usar las credenciales de Amonra ni de producción.
5. Ejecutar Run NPM Install en el entorno Linux de la aplicación y reiniciar. Verificar GET /health, Swagger, autenticación y la conexión con un agente de prueba.
6. Para revertir una actualización restaurar la versión anterior en la raíz privada, conservar la configuración, reinstalar si cambió el lockfile y reiniciar. Heroku mantiene su Procfile y su comando de inicio.
