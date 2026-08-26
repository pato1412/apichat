📂 Estructura de carpetas recomendadaCrea una carpeta dedicada en la raíz de tu disco (por ejemplo, C:\) exclusiva para tus servicios backend. 
Una estructura limpia y profesional se ve así:
📂 C:\backend-apps\ (O el nombre de tu preferencia)
📂 produccion\ (Tu API principal de producción)
📂 facturacion\ (El sistema de facturación)
📂 webchat\ (El servidor de chat/WebSockets)🚀 

¿Cómo se conecta con el Frontend e IIS?Como los proyectos backend corren en carpetas separadas, la configuración para que funcionen con tu arquitectura actual requiere tres pasos clave:

Puertos diferentes: 
Cada proyecto de Node.js debe escuchar en un puerto local distinto dentro del VPS.
produccion: Puerto 3000
facturacion: Puerto 3001
webchat: Puerto 3002

Gestión de procesos: No ejecutes Node.js abriendo la consola manualmente. 
Instala PM2 de forma global en tu VPS para que los tres proyectos corran en segundo plano y se reinicien solos si el servidor se apaga:bash

-- Se instala solo una vez
npm install pm2 -g

-- Por cada api que quiera registrar

Abro una terminal de visual code desde donde esta instalado el proyecto

pm2 start server.js --name "api-chatbox"
pm2 save

Si hago algun cambio en el codigo es necesario restart el servicio

pm2 restart api-chatbox

-- Para saber si hay algun error en los servidores correr
pm2 logs

-- Para listar todos los servicios ejecutados
pm2 list

pm2save hace que cuando se reinicie el servidor pm2 vuelva a lebantar el servicio, en esta pc ya esta instalado el paquete.

npm install -g pm2-windows-service

pm2-service-install -n PM2
