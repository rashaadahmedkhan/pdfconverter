"use client";

import { useState, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Upload, FileText, Download, X, AlertCircle, CheckCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type Format = "epub" | "azw3";
type Status = "idle" | "uploading" | "converting" | "done" | "error";

const MAX_SIZE_MB = 15;
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<Format>("epub");
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFilename, setDownloadFilename] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = useCallback(() => {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setFile(null);
    setStatus("idle");
    setProgress(0);
    setErrorMsg("");
    setDownloadUrl(null);
    setDownloadFilename("");
  }, [downloadUrl]);

  const handleFile = useCallback((f: File) => {
    if (!f.name.toLowerCase().endsWith(".pdf")) {
      setErrorMsg("Only PDF files are accepted.");
      setStatus("error");
      return;
    }
    if (f.size > MAX_SIZE_BYTES) {
      setErrorMsg(`File is too large. Maximum size is ${MAX_SIZE_MB} MB.`);
      setStatus("error");
      return;
    }
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setDownloadUrl(null);
    setDownloadFilename("");
    setErrorMsg("");
    setStatus("idle");
    setFile(f);
  }, [downloadUrl]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const dropped = e.dataTransfer.files[0];
      if (dropped) handleFile(dropped);
    },
    [handleFile]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = e.target.files?.[0];
      if (selected) handleFile(selected);
      e.target.value = "";
    },
    [handleFile]
  );

  const handleConvert = async () => {
    if (!file) return;

    setStatus("uploading");
    setProgress(10);
    setErrorMsg("");
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("format", format);

    try {
      setProgress(30);
      setStatus("converting");

      const res = await fetch("/api/convert", {
        method: "POST",
        body: formData,
      });

      setProgress(80);

      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: "Conversion failed." }));
        throw new Error(data.error || "Conversion failed.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);

      const contentDisposition = res.headers.get("Content-Disposition") || "";
      const match = contentDisposition.match(/filename="(.+?)"/);
      const filename = match ? match[1] : `converted.${format}`;

      setDownloadUrl(url);
      setDownloadFilename(filename);
      setProgress(100);
      setStatus("done");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "An unexpected error occurred.");
      setStatus("error");
      setProgress(0);
    }
  };

  const handleDownload = () => {
    if (!downloadUrl) return;
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = downloadFilename;
    a.click();
  };

  const fileSizeMB = file ? (file.size / (1024 * 1024)).toFixed(2) : null;

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-xl">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary mb-4">
            <FileText className="w-7 h-7 text-primary-foreground" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900">PDF Converter</h1>
          <p className="text-slate-500 mt-2 text-sm">
            Convert PDF to EPUB or AZW3 — instantly, no files stored.
          </p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-5">
          {/* Drop zone */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload PDF"
            className={cn(
              "relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors",
              isDragging
                ? "border-primary bg-primary/5"
                : "border-slate-200 hover:border-slate-300 hover:bg-slate-50",
              file && "border-slate-300 bg-slate-50"
            )}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={handleInputChange}
            />

            {file ? (
              <div className="flex items-center gap-3 justify-center">
                <FileText className="w-8 h-8 text-primary flex-shrink-0" />
                <div className="text-left min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{file.name}</p>
                  <p className="text-xs text-slate-400">{fileSizeMB} MB</p>
                </div>
                <button
                  aria-label="Remove file"
                  className="ml-auto p-1 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600"
                  onClick={(e) => { e.stopPropagation(); reset(); }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <Upload className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-600">
                  Drag & drop or{" "}
                  <span className="text-primary underline underline-offset-2">browse</span>
                </p>
                <p className="text-xs text-slate-400">PDF only — up to {MAX_SIZE_MB} MB</p>
              </div>
            )}
          </div>

          {/* Format selector */}
          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">Output format</p>
            <div className="grid grid-cols-2 gap-3">
              {(["epub", "azw3"] as Format[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFormat(f)}
                  className={cn(
                    "py-3 rounded-xl border text-sm font-semibold uppercase tracking-wide transition-colors",
                    format === f
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-50"
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* Progress */}
          {(status === "uploading" || status === "converting") && (
            <div className="space-y-1.5">
              <Progress value={progress} className="h-2" />
              <p className="text-xs text-slate-400 text-right">
                {status === "uploading" ? "Uploading…" : "Converting…"}
              </p>
            </div>
          )}

          {/* Error */}
          {status === "error" && (
            <div className="flex items-start gap-2 text-red-600 bg-red-50 rounded-xl px-4 py-3 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Success */}
          {status === "done" && (
            <div className="flex items-center gap-2 text-green-700 bg-green-50 rounded-xl px-4 py-3 text-sm">
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
              <span>Conversion complete!</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3">
            {status !== "done" ? (
              <Button
                className="flex-1"
                disabled={!file || status === "uploading" || status === "converting"}
                onClick={handleConvert}
              >
                {status === "uploading" || status === "converting" ? "Converting…" : "Convert"}
              </Button>
            ) : (
              <>
                <Button variant="outline" className="flex-1" onClick={reset}>
                  Convert another
                </Button>
                <Button className="flex-1" onClick={handleDownload}>
                  <Download className="w-4 h-4" />
                  Download {downloadFilename.split(".").pop()?.toUpperCase()}
                </Button>
              </>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-slate-400 mt-5">
          Files are processed in memory and never stored.
        </p>
      </div>
    </main>
  );
}
