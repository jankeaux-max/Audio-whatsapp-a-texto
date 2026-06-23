import React, { useState, useEffect } from "react";
import { 
  Sparkles, 
  HelpCircle, 
  Upload, 
  FileText, 
  Copy, 
  Check, 
  Download, 
  RefreshCw, 
  Info,
  CheckCircle2, 
  AlertTriangle,
  Clock,
  Trash2,
  ChevronDown,
  Loader2,
  FileAudio
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { PaymentItem } from "./types";
import AudioUploader, { UploadedFile } from "./components/AudioUploader";
import EditablePaymentTable from "./components/EditablePaymentTable";

interface FileTranscription {
  fileName: string;
  text: string;
}

export default function App() {
  // Config state
  const [configConfigured, setConfigConfigured] = useState<boolean | null>(null);

  // Input states
  const [activeTab, setActiveTab] = useState<"upload" | "text">("upload");
  const [textToProcess, setTextToProcess] = useState("");

  // Processing flow states
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentProcessingFile, setCurrentProcessingFile] = useState<string | null>(null);
  const [reassuringMessageIdx, setReassuringMessageIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Results state - accumulates over multiple files
  const [transcriptions, setTranscriptions] = useState<FileTranscription[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [copyFeedback, setCopyFeedback] = useState(false);

  const reassuringMessages = [
    "Escuchando el audio de WhatsApp con atención...",
    "Transcribiendo voz a texto verbatim con Gemini AI...",
    "Reconociendo nombres, apellidos y códigos de clientes...",
    "Detectando montos, monedas e importes transferidos...",
    "Mapeando observaciones, bancos, Nequi y Daviplata...",
    "Organizando el listado estructurado para contabilidad pública..."
  ];

  useEffect(() => {
    // Check key availability
    fetch("/api/config-check")
      .then((res) => res.json())
      .then((data) => setConfigConfigured(data.configured))
      .catch(() => setConfigConfigured(false));
  }, []);

  // Cycle reassuring message while loading
  useEffect(() => {
    let interval: any;
    if (isProcessing) {
      interval = setInterval(() => {
        setReassuringMessageIdx((prev) => (prev + 1) % reassuringMessages.length);
      }, 3500);
    } else {
      setReassuringMessageIdx(0);
    }
    return () => clearInterval(interval);
  }, [isProcessing]);

  // Multiple audio processing handler
  const handleUploadsComplete = async (files: UploadedFile[]) => {
    if (files.length === 0) return;
    
    setIsProcessing(true);
    setError(null);

    // Track if any errors occurred during batch processing
    const failedFiles: string[] = [];

    // Process each audio file sequentially and append the results
    for (const file of files) {
      setCurrentProcessingFile(file.name);
      try {
        const response = await fetch("/api/process-audio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ 
            audioBase64: file.base64Data, 
            mimeType: file.mimeType 
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || `Error processing ${file.name}`);
        }

        const data = await response.json();
        
        // Save transcription for this file
        const newTranscription = data.transcription || "Transcripción no recuperada.";
        setTranscriptions(prev => [
          ...prev, 
          { fileName: file.name, text: newTranscription }
        ]);

        // Map and append payments to the main table
        if (data.payments && Array.isArray(data.payments)) {
          const processedList = data.payments.map((p: any) => ({
            id: Math.random().toString(36).substring(2, 9),
            client: p.client || "Cliente",
            value: Number(p.value) || 0,
            observation: p.observation || "No especificada"
          }));
          
          // APPEND to existing payments
          setPayments(prev => [...prev, ...processedList]);
        }
      } catch (err: any) {
        console.error(`Error procesando archivo ${file.name}:`, err);
        failedFiles.push(file.name);
      }
    }

    // Done processing all files
    setIsProcessing(false);
    setCurrentProcessingFile(null);

    if (failedFiles.length > 0) {
      setError(`No se pudieron procesar los siguientes archivos de audio: ${failedFiles.join(", ")}. Por favor verifica que sean archivos de sonido válidos.`);
    }
  };

  // Text processing handler
  const handleTextProcess = async () => {
    if (!textToProcess.trim()) return;
    setIsProcessing(true);
    setError(null);

    try {
      const response = await fetch("/api/process-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textToProcess }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Algo salió mal al analizar el texto.");
      }

      const data = await response.json();

      if (data.payments && Array.isArray(data.payments)) {
        const processedList = data.payments.map((p: any) => ({
          id: Math.random().toString(36).substring(2, 9),
          client: p.client || "Cliente",
          value: Number(p.value) || 0,
          observation: p.observation || "No especificada"
        }));

        // APPEND to existing payments
        setPayments(prev => [...prev, ...processedList]);
        
        // Save description text as pseudo-transcription
        setTranscriptions(prev => [
          ...prev, 
          { fileName: "Texto Pegado", text: textToProcess }
        ]);
        
        setTextToProcess("");
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Error al conectar con el asistente de análisis de texto.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Copy text in exact requested format: "Cliente 1234 - valor: 50000 - Observacion: transferencia electronica"
  const copyFormattedListToClipboard = () => {
    if (payments.length === 0) return;
    
    const textLines = payments.map(
      (item) => `Cliente ${item.client} - valor: ${item.value} - Observacion: ${item.observation}`
    );
    const clipboardText = textLines.join("\n");

    navigator.clipboard.writeText(clipboardText).then(() => {
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2000);
    });
  };

  // Export as Excel-safe CSV (using UTF-8 with BOM and ; as delimiter)
  const exportToCSV = () => {
    if (payments.length === 0) return;

    const headers = ["Cliente", "Valor", "Observacion"];
    
    const rows = payments.map((item) => [
      item.client,
      item.value,
      item.observation
    ]);

    // Format fields with quotes to prevent issues with special characters or breaks
    const csvContent = [
      headers.join(";"),
      ...rows.map(row => row.map(val => {
        const escaped = String(val).replace(/"/g, '""');
        return `"${escaped}"`;
      }).join(";"))
    ].join("\n");

    // Prepend UTF-8 BOM to guarantee accents/characters load perfectly in Excel
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Listado_Pagos_Clientes_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const loadExample = () => {
    const examples: PaymentItem[] = [
      { id: "e1", client: "1234", value: 50000, observation: "transferencia electronica" },
      { id: "e2", client: "9876", value: 35000, observation: "pago efectivo" },
      { id: "e3", client: "Carlos Gómez", value: 120000, observation: "Nequi" }
    ];
    setPayments(prev => [...prev, ...examples]);
    setTranscriptions(prev => [
      ...prev,
      { fileName: "WhatsApp_Audio_Pru.ogg", text: "Hola buenos días, el Cliente 1234 me envió un valor de 50000 en transferencia electrónica, y luego el 9876 pagó un valor de 35000 por pago efectivo, ah y Carlos Gómez pagó 120000 por Nequi." }
    ]);
    setError(null);
  };

  const clearWorkspace = () => {
    setPayments([]);
    setTranscriptions([]);
    setTextToProcess("");
    setError(null);
  };

  return (
    <div className="min-h-screen bg-slate-50/50 text-slate-800 font-sans leading-relaxed flex flex-col justify-between" id="main-applet-root">
      <div>
        {/* Top Ledger Header */}
        <nav className="bg-white border-b border-slate-100 sticky top-0 z-40 shadow-sm" id="navbar">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-md shadow-emerald-100">
                  <Sparkles className="w-5.5 h-5.5 animate-pulse" />
                </div>
                <div>
                  <h1 className="text-md font-bold tracking-tight text-slate-900 flex items-center gap-1.5">
                    Conversor Multi-Audio de Pagos WhatsApp
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-medium border border-emerald-100/30">
                      V2.0
                    </span>
                  </h1>
                  <p className="text-xs text-slate-450 mt-0.5">Sube múltiples audios, transcríbelos y unifícalos en un solo CSV / Excel</p>
                </div>
              </div>

              {/* Quick Metrics */}
              <div className="flex items-center gap-4 text-xs text-slate-500 shrink-0">
                {configConfigured === false && (
                  <div className="flex items-center gap-1.5 bg-amber-50 text-amber-700 px-3 py-1.5 rounded-lg border border-amber-100">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 animate-bounce" />
                    <span>Por favor, configura tu <b>GEMINI_API_KEY</b> en Secrets</span>
                  </div>
                )}
                {configConfigured === true && (
                  <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-800 px-3 py-1.5 rounded-lg border border-emerald-100">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Gemini AI Conectado</span>
                  </div>
                )}
                <div className="hidden md:flex items-center gap-2 bg-slate-100 rounded-lg px-3 py-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono text-slate-600">Gestión Contable</span>
                </div>
              </div>
            </div>
          </div>
        </nav>

        {/* Main Container */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          
          {/* Help banner */}
          <div className="mb-8 p-4 bg-white border border-slate-100 rounded-2xl flex gap-3.5 items-start shadow-sm" id="banner-tutorial">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0 mt-0.5 animate-bounce">
              <Info className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-semibold text-slate-800 text-xs">Sube múltiples audios y unifica tu contabilidad</h4>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Descarga uno o varios audios directamente de tus chats de WhatsApp Web o de tu celular (.ogg, .mp3, .m4a, .opus, etc.) y arrástralos aquí. 
                Cada archivo de voz se procesará secuencialmente, extrayendo los pagos, observaciones e importes de clientes, y **se anexará consecutivamente a la misma lista única** para que exportes un solo archivo Excel/CSV unificado.
              </p>
            </div>
          </div>

          {/* Workspace grid */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-start">
            
            {/* Left Panel: Inputs (2 Columns) */}
            <div className="lg:col-span-2 flex flex-col gap-6" id="input-workflow-column">
              <div className="bg-white border border-slate-100 rounded-2xl p-5 md:p-6 shadow-sm">
                <div className="mb-4">
                  <h2 className="text-sm font-bold text-slate-800">Métodos de Carga</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Selecciona el método de ingreso de información de pagos</p>
                </div>

                {/* Tabs */}
                <div className="grid grid-cols-2 gap-1 bg-slate-100/80 p-1 rounded-xl mb-6">
                  <button
                    type="button"
                    onClick={() => setActiveTab("upload")}
                    className={`flex flex-col items-center gap-1.5 py-2 px-1 text-[11px] font-semibold rounded-lg transition-all cursor-pointer ${
                      activeTab === "upload" 
                        ? "bg-white text-emerald-800 shadow-sm" 
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                    id="tab-upload"
                  >
                    <Upload className="w-4 h-4" />
                    Subir Uno o Varios Audios
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("text")}
                    className={`flex flex-col items-center gap-1.5 py-2 px-1 text-[11px] font-semibold rounded-lg transition-all cursor-pointer ${
                      activeTab === "text" 
                        ? "bg-white text-emerald-800 shadow-sm" 
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                    id="tab-text"
                  >
                    <FileText className="w-4 h-4" />
                    Pegar Texto Manual
                  </button>
                </div>

                {/* Tabs Views */}
                <div className="min-h-[160px] flex flex-col justify-center">
                  <AnimatePresence mode="wait">
                    {activeTab === "upload" && (
                      <motion.div
                        key="upload"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.15 }}
                      >
                        <AudioUploader onUploadsComplete={handleUploadsComplete} isProcessing={isProcessing} />
                      </motion.div>
                    )}

                    {activeTab === "text" && (
                      <motion.div
                        key="text"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.15 }}
                        className="flex flex-col gap-3"
                      >
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="text-pasted-input" className="text-xs font-semibold text-slate-700">
                            Mensaje de WhatsApp o Notas de Transferencias
                          </label>
                          <textarea
                            id="text-pasted-input"
                            rows={5}
                            value={textToProcess}
                            onChange={(e) => setTextToProcess(e.target.value)}
                            placeholder="Ej: Cliente 5543 pagó un valor de 150000 - Observacion: transferencia electrónica, y Cliente 1234 pagó 50000 - Observacion: efectivo"
                            className="w-full border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl p-3 text-xs outline-none resize-y"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleTextProcess}
                          disabled={isProcessing || !textToProcess.trim()}
                          id="btn-process-text"
                          className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" />
                          Procesar y Anexar
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Utility actions */}
                <div className="border-t border-slate-100 mt-6 pt-5 flex items-center justify-between text-xs text-slate-400">
                  <button
                    type="button"
                    onClick={loadExample}
                    className="hover:text-emerald-700 font-medium cursor-pointer transition-colors flex items-center gap-1"
                    id="btn-load-example"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Cargar datos demo de prueba
                  </button>
                  <button
                    type="button"
                    onClick={clearWorkspace}
                    className="hover:text-red-700 transition-colors cursor-pointer flex items-center gap-1"
                    id="btn-clear-workspace"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Limpiar todo
                  </button>
                </div>
              </div>

              {/* Quick validation guideline */}
              <div className="bg-slate-950 text-slate-200 rounded-2xl p-5 shadow-sm border border-slate-800">
                <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider font-mono block mb-1">Formato de Salida Requerido</span>
                <p className="text-xs text-slate-400 leading-relaxed">
                  El listado estructurado mantendrá estrictamente este formato en cada fila, ideal para importar de manera ágil a sistemas contables:
                </p>
                <div className="bg-slate-900 rounded-xl p-3.5 mt-3 font-mono text-[10.5px] text-emerald-100 border border-slate-800 leading-relaxed overflow-x-auto">
                  Cliente [Código/Nombre] - valor: [Número] - Observacion: [Descripción]
                </div>
                <p className="text-[10px] text-slate-500 mt-3 leading-relaxed">
                  Nuestra tecnología convierte números expresados en texto natural (ej: "cincuenta mil pesos") a valores crudos numéricos (<code className="text-emerald-400 font-mono">50000</code>).
                </p>
              </div>
            </div>

            {/* Right Panel: Transcription and Table (3 Columns) */}
            <div className="lg:col-span-3 flex flex-col gap-6" id="output-workflow-column">
              
              {/* Display Loader */}
              {isProcessing && (
                <div className="bg-white border border-slate-100 rounded-2xl p-10 shadow-sm flex flex-col items-center justify-center text-center gap-5 min-h-[300px]" id="processing-loader">
                  <div className="relative">
                    <div className="w-14 h-14 border-4 border-emerald-100 border-t-emerald-600 rounded-full animate-spin" />
                    <Sparkles className="w-5 h-5 text-emerald-600 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-800 text-sm">
                      {currentProcessingFile ? `Procesando: ${currentProcessingFile}` : "Procesando con Gemini AI..."}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">Transcribiendo y extrayendo datos estructurados...</p>
                  </div>
                  
                  {/* Reassuring cycle */}
                  <span className="text-xs text-emerald-600 bg-emerald-50 px-3.5 py-1.5 rounded-full font-medium animate-pulse border border-emerald-100">
                    {reassuringMessages[reassuringMessageIdx]}
                  </span>
                </div>
              )}

              {/* Display Errors */}
              {error && !isProcessing && (
                <div className="bg-white border border-red-100 rounded-2xl p-8 shadow-sm flex flex-col items-center text-center gap-4 border-l-4 border-l-red-500" id="error-card">
                  <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center text-red-600">
                    <AlertTriangle className="w-6 h-6 animate-bounce" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-800 text-sm">Aviso de Procesamiento</h3>
                    <p className="text-xs text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">{error}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Aceptar
                  </button>
                </div>
              )}

              {/* Main workflows view */}
              {!isProcessing && (
                <>
                  {/* Historial de Transcripciones */}
                  {transcriptions.length > 0 && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-emerald-50/30 border border-emerald-100/50 rounded-2xl p-5 shadow-sm flex flex-col gap-3"
                      id="transcription-history-card"
                    >
                      <div className="flex items-center justify-between border-b border-emerald-100/30 pb-2">
                        <span className="text-xs font-bold text-emerald-900 flex items-center gap-2">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                          </span>
                          Audios WhatsApp Transcritos ({transcriptions.length})
                        </span>
                      </div>
                      
                      <div className="space-y-3.5 max-h-60 overflow-y-auto pr-1">
                        {transcriptions.map((t, idx) => (
                          <div key={idx} className="bg-white/80 p-3 rounded-xl border border-slate-100 text-xs">
                            <div className="flex items-center gap-1.5 text-slate-500 font-bold mb-1.5 font-mono text-[10px]">
                              <FileAudio className="w-3.5 h-3.5 text-emerald-600" />
                              <span>{t.fileName}</span>
                            </div>
                            <p className="text-slate-600 italic leading-relaxed">
                              "{t.text}"
                            </p>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {/* Ledger Table */}
                  <EditablePaymentTable payments={payments} onChange={(updated) => setPayments(updated)} />

                  {/* Action panel to Copy or Export */}
                  {payments.length > 0 && (
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full"
                      id="exporter-actions-deck"
                    >
                      {/* Copy to clipboard in verbatim format */}
                      <button
                        type="button"
                        onClick={copyFormattedListToClipboard}
                        id="btn-copy-formatted"
                        className="flex items-center justify-center gap-2.5 p-4 bg-white hover:bg-slate-50 border border-slate-100 hover:border-slate-200 rounded-2xl text-slate-700 font-semibold text-xs shadow-sm cursor-pointer transition-all active:scale-[0.98]"
                      >
                        {copyFeedback ? (
                          <>
                            <Check className="w-5 h-5 text-emerald-600" />
                            <span className="text-emerald-600 font-bold">¡Copiado en formato requerido!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-5 h-5 text-slate-400" />
                            <span>Copiar Listado (Formato de Texto Requerido)</span>
                          </>
                        )}
                      </button>

                      {/* Download CSV */}
                      <button
                        type="button"
                        onClick={exportToCSV}
                        id="btn-export-csv"
                        className="flex items-center justify-center gap-2.5 p-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-2xl shadow-md shadow-emerald-100 cursor-pointer transition-all active:scale-[0.98]"
                      >
                        <Download className="w-5 h-5" />
                        <span>Exportar Listado Unificado (.CSV de Excel)</span>
                      </button>
                    </motion.div>
                  )}
                </>
              )}

              {/* Quick instructions details */}
              {payments.length > 0 && (
                <div className="p-4.5 bg-slate-100/60 rounded-2xl border border-slate-200/50 text-[11px] text-slate-500 leading-relaxed">
                  <span className="font-semibold text-slate-700 block mb-1">💡 Consejos para la Sincronización Contable:</span>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Al exportar el archivo CSV se generará un único ledger consolidado con todos los registros extraídos de los múltiples audios.</li>
                    <li>El delimitador del archivo es el punto y coma (<code className="bg-slate-200/50 px-1 py-0.5 rounded text-[10px] font-mono">;</code>) garantizando que Excel separe de inmediato las columnas: Cliente, Valor, Observación.</li>
                    <li>Puedes hacer clic en "Limpiar todo" en el menú lateral si consideras iniciar un nuevo lote desde cero.</li>
                  </ul>
                </div>
              )}
            </div>

          </div>
        </main>
      </div>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-100 py-4 mt-12 text-center text-xs text-slate-450">
        <p>© {new Date().getFullYear()} Conversor de Pagos de WhatsApp - Optimizado con Gemini AI</p>
      </footer>
    </div>
  );
}
