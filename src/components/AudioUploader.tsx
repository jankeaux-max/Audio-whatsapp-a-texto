import React, { useState, useRef } from "react";
import { Upload, FileAudio, AlertCircle, CheckCircle2, ListMusic, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export interface UploadedFile {
  name: string;
  size: string;
  base64Data: string;
  mimeType: string;
}

interface AudioUploaderProps {
  onUploadsComplete: (files: UploadedFile[]) => void;
  isProcessing: boolean;
}

export default function AudioUploader({ onUploadsComplete, isProcessing }: AudioUploaderProps) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<Omit<UploadedFile, 'base64Data'>[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const processFiles = async (files: FileList) => {
    setError(null);
    const validFiles: File[] = [];
    const fileDetails: Omit<UploadedFile, 'base64Data'>[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      
      const isAudio = file.type.startsWith("audio/") || 
                      file.name.endsWith(".ogg") || 
                      file.name.endsWith(".m4a") || 
                      file.name.endsWith(".mp3") || 
                      file.name.endsWith(".wav") ||
                      file.name.endsWith(".aac") ||
                      file.name.endsWith(".opus");

      if (!isAudio) {
        setError(`El archivo "${file.name}" no es un audio soportado. Sube audios como .ogg, .mp3, .m4a, o .wav.`);
        return;
      }

      if (file.size > 20 * 1024 * 1024) {
        setError(`El archivo "${file.name}" supera el límite de 20MB.`);
        return;
      }

      validFiles.push(file);
      fileDetails.push({
        name: file.name,
        size: formatFileSize(file.size),
        mimeType: file.type || "audio/ogg"
      });
    }

    if (validFiles.length === 0) return;

    setSelectedFiles(fileDetails);

    // Convert all valid files to Base64 asynchronously
    const conversionPromises = validFiles.map((file) => {
      return new Promise<UploadedFile>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onloadend = () => {
          const base64String = reader.result as string;
          const base64Data = base64String.split(",")[1];
          resolve({
            name: file.name,
            size: formatFileSize(file.size),
            base64Data,
            mimeType: file.type || "audio/ogg"
          });
        };
        reader.onerror = () => reject(new Error("Error leyendo el archivo."));
      });
    });

    try {
      const results = await Promise.all(conversionPromises);
      onUploadsComplete(results);
    } catch (err: any) {
      setError("Error al leer uno de los archivos de audio.");
      console.error(err);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
    }
  };

  const onButtonClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="flex flex-col gap-3.5 w-full" id="audio-uploader-section">
      <div 
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={onButtonClick}
        className={`relative flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
          dragActive 
            ? "border-emerald-500 bg-emerald-50/45" 
            : "border-slate-200 hover:border-slate-300 bg-white shadow-sm/30"
        } ${isProcessing ? "pointer-events-none opacity-60" : ""}`}
        id="drop-zone-audio"
      >
        <input 
          ref={fileInputRef}
          type="file" 
          id="input-file-upload" 
          multiple={true} 
          accept="audio/*,.ogg,.mp3,.m4a,.wav,.aac,.opus"
          onChange={handleChange}
          className="hidden" 
        />

        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-emerald-50/80 flex items-center justify-center text-emerald-600">
            <Upload className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <p className="font-semibold text-slate-800 text-sm">
              Arrastra y suelta uno o varios audios de WhatsApp aquí
            </p>
            <p className="text-xs text-slate-400 mt-1">
              O haz click para buscar múltiples archivos en tu dispositivo
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 justify-center mt-0.5">
            <span className="text-[10px] text-slate-400 border border-slate-100 rounded-full px-2.5 py-0.5 bg-slate-50 font-medium font-mono">
              Soporta: OGG, MP3, M4A, Opus, WAV
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3.5 bg-red-50 border border-red-100 text-red-700 text-xs rounded-xl" id="uploader-error">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {selectedFiles.length > 0 && !error && (
        <div className="flex flex-col gap-2 bg-slate-50/50 border border-slate-100 rounded-2xl p-4" id="loaded-audios-list">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-1">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <ListMusic className="w-4 h-4 text-emerald-600" />
              Archivos en cola ({selectedFiles.length})
            </span>
            {isProcessing && (
              <span className="text-[10px] text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full font-semibold animate-pulse flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" /> Procesando cola...
              </span>
            )}
          </div>
          
          <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
            {selectedFiles.map((file, idx) => (
              <motion.div 
                initial={{ opacity: 0, x: -5 }}
                animate={{ opacity: 1, x: 0 }}
                key={idx}
                className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-xl text-xs"
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <FileAudio className="w-4 h-4 text-emerald-600 shrink-0 animate-bounce" />
                  <div className="overflow-hidden">
                    <p className="font-semibold text-slate-700 truncate" title={file.name}>{file.name}</p>
                    <p className="text-[10px] text-slate-450 mt-0.5">{file.size}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0">
                  Listo para transcribir
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
