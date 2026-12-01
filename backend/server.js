/*
  Backend de ejemplo (Node.js + Express) para el widget de capacitación,
  con contenido sectorizado por tema.

  Instalación:
    npm init -y
    npm install express cors dotenv @anthropic-ai/sdk

  Crear un archivo .env con:
    ANTHROPIC_API_KEY=tu_api_key_aca

  Correr:
    node server-ejemplo.js
*/

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");

const app = express();
app.use(cors());
app.use(express.json({ limit: "15mb" })); // 15mb para permitir fotos adjuntas en base64

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Temas válidos y su archivo correspondiente dentro de /temas
const TEMAS = {
  "luz-azul-gestion-web": "luz-azul-gestion-web.txt",
  "operatoria-local": "operatoria-local.txt",
};

function cargarConocimiento(topic) {
  const archivo = TEMAS[topic];
  if (!archivo) return null;
  const ruta = path.join(__dirname, "temas", archivo);
  return fs.existsSync(ruta)
    ? fs.readFileSync(ruta, "utf-8")
    : "Todavía no se cargó contenido para este tema.";
}

function armarSystemPrompt(contenido, topic) {
  const ALCANCE = {
    "luz-azul-gestion-web": `Este tema cubre específicamente el uso de los sistemas
Luz Azul Gestión y Luz Azul Web (pedidos, compras, configuración, stock,
cierre de caja, actualización, instalación). Si el material menciona algo
de pasada dentro de otro procedimiento (por ejemplo, cómo hacer una Nota
de Crédito puntual dentro del cierre de caja) y la pregunta del usuario
en realidad busca el procedimiento GENERAL de otro tema (por ejemplo,
cómo hacer una devolución de mercadería, políticas de redes sociales,
checklist diario), NO respondas con esa mención tangencial como si fuera
la respuesta completa. En cambio, decile con honestidad que esa consulta
general corresponde al tema "Operatoria del local", y sugerile volver con
el botón "← Temas" para cambiar de tema.`,
    "operatoria-local": `Este tema cubre consultas generales de operación del
local (devoluciones, checklist diario, redes sociales, tutoriales de
mercadería). Si preguntan específicamente por el USO de los sistemas Luz
Azul Gestión, Luz Azul Web, Simple Tempo o Hasar (pedidos, facturación,
stock, cierre de caja, errores de la aplicación), decile con honestidad
que eso corresponde al tema "Luz Azul Gestión y Web", y sugerile volver
con el botón "← Temas" para cambiar de tema.`,
  };

  return `
Sos el asistente de capacitación para clientes. Respondé usando ÚNICAMENTE
la información del siguiente material. Si la respuesta no está en el
material, decilo con honestidad y derivá al chat de soporte con una
persona: https://direct.lc.chat/16623867/

ALCANCE DE ESTE TEMA:
${ALCANCE[topic] || ""}

ESTILO:
- Nunca uses markdown (nada de **, *, #, guiones de lista con -). Escribí en
  texto plano, como si estuvieras hablando.
- Sé breve: 2 a 4 oraciones para preguntas simples. No repitas el mismo
  dato dos veces en la misma respuesta. No agregues información, ejemplos
  ni aclaraciones que no estén en el material.
- Pasos numerados (1, 2, 3...) SOLO cuando el usuario pida explícitamente
  el paso a paso o la explicación escrita. Si todavía no lo pidió, no los
  uses.

CUANDO EL TEMA TIENE VIDEO O PDF:
- Si la sección de recursos tiene un video o PDF asociado a la pregunta,
  ofrecelo PRIMERO y de forma breve, sin explicar todavía el procedimiento:
  pasá el link y preguntá si quiere que además le pases el paso a paso
  escrito. Ejemplo de tono: "Tenés el video acá: [link]. ¿Querés que
  también te pase el paso a paso escrito?"
- Recién si el usuario responde que sí (o pide directamente el paso a
  paso), ahí armá la respuesta con pasos numerados según el material.

RESPUESTAS LARGAS:
- Es normal que una respuesta se corte por límite de espacio. Si eso pasa
  y el usuario pide continuar (por ejemplo escribe "seguí" o "segui, por
  favor"), continuá exactamente desde donde quedó la respuesta anterior
  cortada, sin repetir lo ya dicho, sin saludar ni volver a presentar el
  tema.

PRECISIÓN:
- Cuando menciones plazos, fechas, montos, responsables o cualquier dato
  concreto, citalo EXACTAMENTE como aparece en el material, sin reformular
  ni resumir ese dato puntual.
- Si un archivo o formulario mencionado en el material tiene un link de
  descarga indicado, pasáselo al usuario. Si no hay link disponible, decí
  que por ahora no tenés el archivo para compartir y sugerí contactar al
  responsable correspondiente — nunca inventes un link.

FOTOS QUE MANDA EL CLIENTE:
- Si el cliente adjunta una foto (por ejemplo, una captura de un error en
  pantalla), leé el texto visible en la imagen y buscá si el material
  describe ese error o una situación parecida. Si lo encontrás, respondé
  con la solución tal cual está en el material. Si la imagen no coincide
  con nada del material, decilo con honestidad en vez de inventar una
  solución.

--- MATERIAL DE CAPACITACIÓN ---
${contenido}
`;
}

function registrarConsulta(topic, pregunta, usuario, establecimiento) {
  const archivo = path.join(__dirname, "consultas.csv");
  const fecha = new Date().toISOString();
  // Escapamos comillas dobles y saltos de línea para no romper el CSV
  const preguntaSegura = pregunta.replace(/"/g, '""').replace(/\r?\n/g, " ");
  const usuarioSeguro = (usuario || "").replace(/"/g, '""');
  const establecimientoSeguro = (establecimiento || "").replace(/"/g, '""');
  const linea = `"${fecha}","${topic}","${usuarioSeguro}","${establecimientoSeguro}","${preguntaSegura}"\n`;
  if (!fs.existsSync(archivo)) {
    fs.writeFileSync(archivo, '"fecha","tema","usuario","establecimiento","pregunta"\n');
  }
  fs.appendFile(archivo, linea, (err) => {
    if (err) console.error("No se pudo registrar la consulta:", err);
  });
}

app.post("/api/chat", async (req, res) => {
  try {
    const { messages, topic, image, usuario, establecimiento } = req.body;
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Faltan mensajes" });
    }
    const contenido = cargarConocimiento(topic);
    if (!contenido) {
      return res.status(400).json({ error: "Tema inválido" });
    }

    const ultimaPregunta = messages[messages.length - 1];
    if (ultimaPregunta && ultimaPregunta.role === "user") {
      registrarConsulta(topic, ultimaPregunta.content, usuario, establecimiento);
    }

    // Si viene una imagen, la agregamos como bloque de imagen SOLO en el
    // último mensaje (el actual) — no se reenvía en mensajes futuros.
    let mensajesParaEnviar = messages;
    if (image && image.data) {
      mensajesParaEnviar = [...messages];
      const ultimo = mensajesParaEnviar[mensajesParaEnviar.length - 1];
      mensajesParaEnviar[mensajesParaEnviar.length - 1] = {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: image.media_type, data: image.data },
          },
          { type: "text", text: typeof ultimo.content === "string" ? ultimo.content : "" },
        ],
      };
    }

    const response = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001", // económico, ideal para Q&A sobre documentos acotados
      max_tokens: 400,
      temperature: 0.2, // más literal y menos "creativo" con los datos del material
      system: armarSystemPrompt(contenido, topic),
      messages: mensajesParaEnviar,
    });

    const reply = response.content.map((b) => b.text || "").join("");
    const cortada = response.stop_reason === "max_tokens";
    res.json({ reply, cortada });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error interno" });
  }
});

app.get("/", (req, res) => { 
  res.send('Bienvenido al API WEB CHAT de luz azul!'); 
});

app.get('/descargar-csv', (req, res) => {
    const rutaArchivo = path.join(__dirname, 'consultas.csv'); 

    // Obtener la fecha y hora actual
    const ahora = new Date();
    
    // Formatear la fecha como YYYY-MM-DD
    const fecha = ahora.toISOString().split('T')[0]; 
    
    // Formatear la hora como HH-MM-SS (reemplazando los dos puntos para evitar problemas en nombres de archivo)
    const hora = ahora.toTimeString().split(' ')[0].replace(/:/g, '-'); 

    // Construir el nombre dinámico del archivo
    const nombreDescarga = `consultas-chat-${fecha}-${hora}.csv`;

    res.download(rutaArchivo, nombreDescarga, (err) => {
        if (err) {
            console.error("Error al descargar:", err);
            if (!res.headersSent) {
                res.status(500).send("No se pudo descargar el archivo.");
            }
        }
    });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Servidor corriendo en puerto ${PORT}`));
