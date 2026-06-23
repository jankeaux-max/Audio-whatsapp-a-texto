import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

// Setup JSON parsing with size limit for audio uploads
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

let aiInstance: GoogleGenAI | null = null;

function getGenAI() {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("La clave GEMINI_API_KEY no está configurada. Por favor, añádela en el panel de secretos en AI Studio.");
    }
    aiInstance = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiInstance;
}

// Endpoint to check availability of Gemini API Key
app.get("/api/config-check", (req, res) => {
  const hasKey = !!process.env.GEMINI_API_KEY;
  res.json({ configured: hasKey });
});

// API Endpoint to process audio data
app.post("/api/process-audio", async (req, res) => {
  try {
    const { audioBase64, mimeType } = req.body;

    if (!audioBase64 || !mimeType) {
      return res.status(400).json({ error: "Falta el archivo de audio (Base64) o su tipo MIME." });
    }

    const ai = getGenAI();

    const audioPart = {
      inlineData: {
        mimeType: mimeType,
        data: audioBase64,
      },
    };

    const promptString = `Estás recibiendo un mensaje de audio de WhatsApp referente a pagos o transferencias recibidas de clientes.
Por favor, analiza el audio atentamente:
1. Realiza una transcripción completa y verbatim del audio al español.
2. Extrae todos los pagos de clientes mencionados en el audio y estructúralos en una lista.
Cada pago o registro de cliente debe contener:
- Cliente: Nombre de la persona o código del cliente mencionado (por ejemplo "Cliente 1234", "María López", o simplemente "1234"). Si no se menciona un número específico y sólo se dice un nombre, extrae el nombre tal cual.
- Valor: El monto exacto mencionado como un número (por ejemplo, "50000" o "12800"). Evita signos de moneda o palabras adicionales en este campo numérico.
- Observación: Detalles, motivo de pago, o método mencionado (por ejemplo "transferencia electronica", "pago en efectivo", "pago de factura", "banco nacional"). Si no se menciona observación, coloca algo genérico del contexto o escribe "No especificada".

Asegúrate de procesar correctamente montos altos y diferentes abreviaturas comunes de transferencias. Devuelve el resultado en formato JSON.`;

    // Attempt list of highly stable flash models to handle high load / transient 503s
    const modelCandidates = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];
    let responseText = "";
    let lastError: any = null;

    // Try each model candidates with retries
    for (const modelName of modelCandidates) {
      let attempts = 3;
      let delay = 1200; // start with 1.2s delay for backoff

      while (attempts > 0) {
        try {
          console.log(`[Gemini API] Intentando procesar audio con modelo: ${modelName} (${attempts} intentos restantes)`);
          const response = await ai.models.generateContent({
            model: modelName,
            contents: [
              audioPart,
              { text: promptString }
            ],
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  transcription: {
                    type: Type.STRING,
                    description: "Transcripción exacta y completa en español de lo que dice el audio de WhatsApp.",
                  },
                  payments: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        client: {
                          type: Type.STRING,
                          description: "Identificación o nombre del cliente. Ej: 'Cliente 1234' o 'Juan Pérez'.",
                        },
                        value: {
                          type: Type.NUMBER,
                          description: "Monto del pago como número entero o flotante.",
                        },
                        observation: {
                          type: Type.STRING,
                          description: "Observación o descripción del pago, o su forma de pago. Ej: 'transferencia electronica', 'pago en efectivo'.",
                        },
                      },
                      required: ["client", "value", "observation"],
                    },
                    description: "Listado de todos los pagos individuales de clientes que se identificaron en el audio.",
                  },
                },
                required: ["transcription", "payments"],
              },
            },
          });

          if (response && response.text) {
            responseText = response.text;
            break; // Success! Break inner retry loop
          }
        } catch (err: any) {
          lastError = err;
          const errMsg = err.message || JSON.stringify(err) || "";
          const isTransient = errMsg.includes("503") || errMsg.includes("UNAVAILABLE") || errMsg.includes("429") || errMsg.includes("RESOURCE_EXHAUSTED");
          
          if (isTransient && attempts > 1) {
            console.warn(`[Gemini API Warning] Error de alta demanda en ${modelName}. Reintentando en ${delay}ms...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2; // Exponential backoff
            attempts--;
          } else {
            // Non-transient or last attempt failed, try next model candidates
            console.warn(`[Gemini API Warning] Falló el modelo ${modelName}:`, errMsg);
            break; // Break inner loop to try next model candidate
          }
        }
      }

      if (responseText) {
        break; // Success! Break outer model candidates loop
      }
    }

    if (!responseText) {
      throw lastError || new Error("No se pudo procesar el audio con ninguno de los modelos disponibles de Gemini.");
    }

    const parsedData = JSON.parse(responseText || "{}");
    res.json(parsedData);

  } catch (error: any) {
    console.error("Error al procesar audio con Gemini:", error);
    res.status(500).json({ error: error.message || "Error al procesar el audio." });
  }
});

// API Endpoint to process input text (alternative when user wants to paste text or an existing transcript)
app.post("/api/process-text", async (req, res) => {
  try {
    const { text } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({ error: "El texto a procesar no puede estar vacío." });
    }

    const ai = getGenAI();

    const promptString = `Analiza el siguiente texto que describe pagos de clientes (como notas de transferencias, chats de WhatsApp o transcripciones manuales).
Extrae todos los registros de pago estructurándolos de forma consistente:
Para cada registro de pago:
- Cliente: Nombre de la persona o código del cliente (por ejemplo "Cliente 1234", "María López").
- Valor: El monto numérico exacto (por ejemplo 15000 o 50000).
- Observación: El medio o detalle de pago mencionado (por ejemplo "transferencia electronica", "efectivo", etc.). Si no hay, coloca "No especificada".

Texto a procesar:
"${text}"`;

    const modelCandidates = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];
    let responseText = "";
    let lastError: any = null;

    for (const modelName of modelCandidates) {
      let attempts = 3;
      let delay = 1000;

      while (attempts > 0) {
        try {
          console.log(`[Gemini API] Intentando procesar texto con modelo: ${modelName} (${attempts} intentos restantes)`);
          const response = await ai.models.generateContent({
            model: modelName,
            contents: promptString,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  payments: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        client: {
                          type: Type.STRING,
                          description: "Identificación, nombre o código de cliente.",
                        },
                        value: {
                          type: Type.NUMBER,
                          description: "Monto o valor pagado como número.",
                        },
                        observation: {
                          type: Type.STRING,
                          description: "Detalle, medio de pago, banco u observación pertinente.",
                        },
                      },
                      required: ["client", "value", "observation"],
                    },
                  },
                },
                required: ["payments"],
              },
            },
          });

          if (response && response.text) {
            responseText = response.text;
            break;
          }
        } catch (err: any) {
          lastError = err;
          const errMsg = err.message || JSON.stringify(err) || "";
          const isTransient = errMsg.includes("503") || errMsg.includes("UNAVAILABLE") || errMsg.includes("429") || errMsg.includes("RESOURCE_EXHAUSTED");

          if (isTransient && attempts > 1) {
            console.warn(`[Gemini API Warning] Error de alta demanda en ${modelName}. Reintentando en ${delay}ms...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2;
            attempts--;
          } else {
            console.warn(`[Gemini API Warning] Falló el modelo ${modelName} parseando texto:`, errMsg);
            break;
          }
        }
      }

      if (responseText) {
        break;
      }
    }

    if (!responseText) {
      throw lastError || new Error("No se pudo procesar el texto con ninguno de los modelos disponibles de Gemini.");
    }

    const parsedData = JSON.parse(responseText || "{}");
    res.json(parsedData);

  } catch (error: any) {
    console.error("Error al procesar texto con Gemini:", error);
    res.status(500).json({ error: error.message || "Error al procesar el texto." });
  }
});

// Setup Vite Dev server or production static serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Corriendo en http://localhost:${PORT}`);
  });
}

startServer();
