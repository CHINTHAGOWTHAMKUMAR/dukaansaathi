import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Send,
  Volume2,
  VolumeX,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  Edit3,
  Plus,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import {
  formatCurrency,
  getSpeechLocale,
  SAMPLE_COMMANDS,
  TRANSLATIONS,
} from '../i18n';
import type {
  AIUnderstandingResult,
  LanguageCode,
  PaymentMethod,
  ProposedTransaction,
  ShopSnapshot,
  Transaction,
} from '../types';

interface VoiceAssistantPanelProps {
  snapshot: ShopSnapshot;
  language: LanguageCode;
  isOnline: boolean;
  onSnapshotUpdate: (snapshot: ShopSnapshot) => void;
  onClose?: () => void;
  compact?: boolean;
}

interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  summary?: string;
  confidence?: number;
  queryResult?: AIUnderstandingResult['queryResult'];
}

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
        confidence: number;
      };
      isFinal: boolean;
    };
    length: number;
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const VoiceAssistantPanel: React.FC<VoiceAssistantPanelProps> = ({
  snapshot,
  language,
  isOnline,
  onSnapshotUpdate,
  onClose,
  compact = false,
}) => {
  const t = TRANSLATIONS[language];
  const [captureMode, setCaptureMode] = useState<'live' | 'audio'>('live');
  const [isListening, setIsListening] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsgs, setWarningMsgs] = useState<string[]>([]);
  const [voiceReplyOn, setVoiceReplyOn] = useState(
    snapshot.shop.aiSettings?.voiceReplyEnabled ?? true
  );
  const [messages, setMessages] = useState<ConversationMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        language === 'te'
          ? 'నమస్కారం! మీరు అమ్మకాలు, ఖర్చులు, ఉధార్ లేదా సరుకు నిల్వ గురించి తెలుగు, హిందీ లేదా ఇంగ్లీష్‌లో మాట్లాడండి.'
          : language === 'hi'
          ? 'नमस्ते! आप बिक्री, खर्च, उधार या स्टॉक के बारे में हिंदी, तेलुगु या अंग्रेजी में बोल सकते हैं।'
          : 'Namaste! Speak naturally in Telugu, Hindi, or English to record sales, Udhar, expenses, or check stock.',
    },
  ]);

  const [pendingTx, setPendingTx] = useState<ProposedTransaction | null>(null);
  const [pendingTranscript, setPendingTranscript] = useState('');
  const [isEditingDraft, setIsEditingDraft] = useState(false);
  const [saveNewUnknownProduct, setSaveNewUnknownProduct] = useState(true);
  const [duplicateConflict, setDuplicateConflict] = useState<Transaction | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pendingTx]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
        currentAudioRef.current?.pause();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const speakResponse = async (replyText: string) => {
    if (!voiceReplyOn || !replyText.trim()) return;
    try {
      currentAudioRef.current?.pause();
      if (isOnline) {
        const { audioBase64, mimeType } = await api.synthesizeSpeech(replyText, language);
        const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
        currentAudioRef.current = audio;
        await audio.play();
        return;
      }
    } catch {
      // Fallback gracefully to browser SpeechSynthesis
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(replyText);
      utter.lang = getSpeechLocale(language);
      window.speechSynthesis.speak(utter);
    }
  };

  const handleUnderstandingResult = async (
    rawTranscript: string,
    understanding: AIUnderstandingResult
  ) => {
    if (understanding.intent === 'confirm_pending' && pendingTx) {
      await handleConfirmAndSave(false);
      return;
    }

    if (understanding.intent === 'cancel_pending') {
      setPendingTx(null);
      setPendingTranscript('');
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: understanding.assistantReply,
        },
      ]);
      await speakResponse(understanding.assistantReply);
      return;
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: understanding.clarificationQuestion || understanding.assistantReply,
        summary: understanding.summary,
        confidence: understanding.confidence,
        queryResult: understanding.queryResult,
      },
    ]);

    if (understanding.proposedTransaction && understanding.needsConfirmation) {
      setPendingTx(understanding.proposedTransaction);
      setPendingTranscript(rawTranscript);
      setIsEditingDraft(false);
    } else if (
      understanding.proposedTransaction &&
      !snapshot.shop.aiSettings?.requireConfirmation &&
      understanding.confidence >= 0.85
    ) {
      setPendingTx(understanding.proposedTransaction);
      setPendingTranscript(rawTranscript);
    } else if (understanding.intent === 'clarify') {
      // Keep any partial draft cleared or prompt user
    }

    await speakResponse(understanding.clarificationQuestion || understanding.assistantReply);
  };

  const processTranscript = async (transcript: string, speechConfidence = 1) => {
    const clean = transcript.trim();
    if (!clean) return;
    if (!isOnline) {
      setErrorMsg(t.voice.offlineNotice);
      return;
    }

    setErrorMsg(null);
    setWarningMsgs([]);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: clean },
    ]);
    setIsProcessing(true);

    try {
      const { understanding } = await api.understandText({
        transcript: clean,
        language,
        speechConfidence,
        pendingTransaction: pendingTx,
      });
      await handleUnderstandingResult(clean, understanding);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'AI service is temporarily unavailable. You can use manual billing below.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const startLiveSpeech = () => {
    setErrorMsg(null);
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (!SpeechRec) {
      // Automatically switch to Gemini Audio Recording if Web Speech API isn't supported
      setCaptureMode('audio');
      startGeminiAudioRecording();
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = getSpeechLocale(language);
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      let gotResult = false;
      rec.onresult = (event) => {
        gotResult = true;
        const result = event.results[0]?.[0];
        const spokenText = result?.transcript || '';
        const conf = result?.confidence ?? 0.85;
        setIsListening(false);
        if (spokenText.trim()) {
          if (conf > 0 && conf < (snapshot.shop.aiSettings?.confidenceThreshold ?? 0.55)) {
            setWarningMsgs([
              `Background noise detected (confidence ${Math.round(conf * 100)}%). Please verify the recognized text carefully.`,
            ]);
          }
          processTranscript(spokenText, conf || 0.85);
        }
      };

      rec.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMsg(
            'Microphone access was denied. Please allow microphone permission in your browser or type/tap a command below.'
          );
        } else if (event.error === 'no-speech') {
          setErrorMsg(
            'No speech detected. Try speaking closer to the microphone or use Gemini Audio recording.'
          );
        } else {
          setErrorMsg(`Speech recognition interrupted (${event.error}). Switching to Gemini Audio or text input works anytime.`);
        }
      };

      rec.onend = () => {
        setIsListening(false);
        if (!gotResult) {
          // Handled cleanly
        }
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setErrorMsg('Could not start speech recognition. Try Gemini Audio mode or type your command.');
    }
  };

  const stopLiveSpeech = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    setIsListening(false);
  };

  const startGeminiAudioRecording = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Microphone recording is not supported in this browser. Please type your command.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'];
      const supportedMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? candidates.find((c) => MediaRecorder.isTypeSupported(c))
          : undefined;
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      const activeMime = recorder.mimeType || supportedMime || 'audio/webm';
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setIsRecordingAudio(false);
        const blob = new Blob(audioChunksRef.current, { type: activeMime });
        if (blob.size < 500) {
          setErrorMsg('Recording was too short or silent. Please hold and speak clearly.');
          return;
        }
        setIsProcessing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result || ''));
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          const { transcript, understanding } = await api.transcribeAndUnderstand({
            audioBase64: base64,
            mimeType: activeMime,
            language,
            pendingTransaction: pendingTx,
          });
          setMessages((prev) => [
            ...prev,
            { id: `u-${Date.now()}`, role: 'user', text: transcript },
          ]);
          await handleUnderstandingResult(transcript, understanding);
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Audio transcription failed. Please try again or type manually.'
          );
        } finally {
          setIsProcessing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingAudio(true);
    } catch {
      setErrorMsg('Microphone permission denied. Please enable mic access in browser settings or use text input.');
    }
  };

  const stopGeminiAudioRecording = () => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleMicToggle = () => {
    if (isProcessing) return;
    if (captureMode === 'live') {
      if (isListening) stopLiveSpeech();
      else startLiveSpeech();
    } else {
      if (isRecordingAudio) stopGeminiAudioRecording();
      else startGeminiAudioRecording();
    }
  };

  const handleConfirmAndSave = async (allowDuplicate: boolean) => {
    if (!pendingTx) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      // Optional guided creation of unknown products before saving transaction
      const finalItems = [...pendingTx.items];
      if (saveNewUnknownProduct && (pendingTx.type === 'sale' || pendingTx.type === 'udhar_sale')) {
        for (let i = 0; i < finalItems.length; i++) {
          const item = finalItems[i];
          if (item.isUnknownProduct && !item.matchedProductId && item.unitPrice > 0) {
            const created = await api.upsertProduct({
              name: item.productName,
              unit: item.unit || 'pcs',
              sellingPrice: item.unitPrice,
              costPrice: Math.round(item.unitPrice * 0.85 * 100) / 100,
              stockQty: Math.max(item.quantity, 10),
              lowStockThreshold: 5,
            });
            finalItems[i] = {
              ...item,
              matchedProductId: created.product.id,
              isUnknownProduct: false,
            };
          }
        }
      }

      const res = await api.createTransaction({
        type: pendingTx.type,
        customerId: pendingTx.matchedCustomerId,
        customerName: pendingTx.customerName,
        paymentMethod: pendingTx.paymentMethod || (pendingTx.type === 'udhar_sale' ? 'credit' : 'cash'),
        category: pendingTx.expenseCategory || undefined,
        notes: pendingTx.notes,
        source: 'voice',
        transcript: pendingTranscript,
        language,
        transactionDate: pendingTx.date,
        totalAmount: pendingTx.totalAmount,
        allowDuplicate,
        items: finalItems.map((it) => ({
          productId: it.matchedProductId,
          productName: it.productName,
          quantity: it.quantity,
          unit: it.unit,
          unitPrice: it.unitPrice,
        })),
      });

      onSnapshotUpdate(res.snapshot);
      setDuplicateConflict(null);
      setPendingTx(null);
      setPendingTranscript('');
      if (res.warnings.length > 0) setWarningMsgs(res.warnings);

      const confirmSuccessMsg =
        language === 'te'
          ? 'అమ్మకం విజయవంతంగా నమోదు అయింది.'
          : language === 'hi'
          ? 'लेन-देन सफलतापूर्वक दर्ज हो गया है।'
          : `Saved ${res.transaction.invoiceNumber} for ${formatCurrency(res.transaction.totalAmount, snapshot.shop.currency)}.`;

      setMessages((prev) => [
        ...prev,
        {
          id: `saved-${Date.now()}`,
          role: 'assistant',
          text: confirmSuccessMsg,
        },
      ]);
      await speakResponse(confirmSuccessMsg);
    } catch (err) {
      if (err instanceof ApiError && err.duplicateDetected && err.existingTransaction) {
        setDuplicateConflict(err.existingTransaction);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save transaction.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const updateDraftItem = (idx: number, field: 'productName' | 'quantity' | 'unitPrice', value: string) => {
    if (!pendingTx) return;
    const nextItems = pendingTx.items.map((item, i) => {
      if (i !== idx) return item;
      const updated = { ...item };
      if (field === 'productName') updated.productName = value;
      else if (field === 'quantity') updated.quantity = Math.max(0, Number(value) || 0);
      else if (field === 'unitPrice') updated.unitPrice = Math.max(0, Number(value) || 0);
      updated.lineTotal = Math.round(updated.quantity * updated.unitPrice * 100) / 100;
      return updated;
    });
    const newTotal = nextItems.reduce((s, it) => s + it.lineTotal, 0);
    setPendingTx({
      ...pendingTx,
      items: nextItems,
      totalAmount: nextItems.length > 0 ? Math.round(newTotal * 100) / 100 : pendingTx.totalAmount,
    });
  };

  return (
    <div className={`flex flex-col ${compact ? 'h-full' : 'min-h-[620px]'} bg-white border border-slate-200 rounded-2xl overflow-hidden`}>
      {/* Header Bar */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
            {t.voice.title}
          </h2>
          <p className="text-xs text-slate-500 truncate">{t.voice.subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center p-0.5 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setCaptureMode('live')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                captureMode === 'live' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.voice.liveMode}
            </button>
            <button
              type="button"
              onClick={() => setCaptureMode('audio')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                captureMode === 'audio' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.voice.geminiAudioMode}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setVoiceReplyOn((v) => !v)}
            title={voiceReplyOn ? 'Mute spoken replies' : 'Enable spoken replies'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            {voiceReplyOn ? <Volume2 className="w-4 h-4 text-teal-700" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Offline / Error / Warning Banners */}
      {!isOnline && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{t.voice.offlineNotice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="px-4 py-2.5 bg-red-50 border-b border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-red-800 font-medium underline shrink-0">
            Dismiss
          </button>
        </div>
      )}
      {warningMsgs.length > 0 && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-800 space-y-0.5">
          {warningMsgs.map((w, idx) => (
            <div key={idx}>{w}</div>
          ))}
        </div>
      )}

      {/* Conversation Stream */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-50/40">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm ${
                msg.role === 'user'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-800'
              }`}
            >
              <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
              {msg.summary && (
                <p className="mt-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                  AI Summary: {msg.summary}
                  {typeof msg.confidence === 'number' && (
                    <span className="ml-2 font-mono">({Math.round(msg.confidence * 100)}%)</span>
                  )}
                </p>
              )}
              {msg.queryResult && (
                <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900">{msg.queryResult.title}</div>
                  {msg.queryResult.metrics?.length > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      {msg.queryResult.metrics.map((m, idx) => (
                        <div key={idx} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                          <div className="text-[11px] text-slate-500">{m.label}</div>
                          <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums">{m.value}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {msg.queryResult.items?.length > 0 && (
                    <div className="divide-y divide-slate-100">
                      {msg.queryResult.items.map((it, idx) => (
                        <div key={idx} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800">{it.name}</span>
                          <span className="text-slate-600 font-mono tabular-nums">{it.detail}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Pending Financial Confirmation Card */}
        {pendingTx && (
          <div className="bg-white border border-teal-600 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-teal-700 uppercase tracking-wide">
                  {pendingTx.type.replace('_', ' ')} · Read-Back Confirmation
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{t.voice.confirmPrompt}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingDraft((e) => !e)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {isEditingDraft ? 'Done Editing' : t.actions.edit}
              </button>
            </div>

            {pendingTx.items.length > 0 && (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {pendingTx.items.map((item, idx) => (
                  <div key={idx} className="p-3 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-sm">
                    {isEditingDraft ? (
                      <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={item.productName}
                          onChange={(e) => updateDraftItem(idx, 'productName', e.target.value)}
                          className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                        />
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="0.1"
                            value={item.quantity}
                            onChange={(e) => updateDraftItem(idx, 'quantity', e.target.value)}
                            className="w-20 h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                          />
                          <span className="text-xs text-slate-500">{item.unit}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-slate-500">₹</span>
                          <input
                            type="number"
                            step="0.5"
                            value={item.unitPrice}
                            onChange={(e) => updateDraftItem(idx, 'unitPrice', e.target.value)}
                            className="w-24 h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                          />
                          <span className="text-xs text-slate-500">/{item.unit}</span>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="font-medium text-slate-900">{item.productName}</span>
                          {item.isUnknownProduct && (
                            <span className="ml-2 text-xs text-amber-700 font-medium">
                              (New item — will add to catalog)
                            </span>
                          )}
                          <div className="text-xs text-slate-500 font-mono tabular-nums">
                            {item.quantity} {item.unit} × {formatCurrency(item.unitPrice, snapshot.shop.currency)}
                          </div>
                        </div>
                        <div className="font-semibold text-slate-900 font-mono tabular-nums">
                          {formatCurrency(item.lineTotal, snapshot.shop.currency)}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <div className="text-xs text-slate-500">Total Amount</div>
                {isEditingDraft ? (
                  <input
                    type="number"
                    value={pendingTx.totalAmount}
                    onChange={(e) =>
                      setPendingTx({ ...pendingTx, totalAmount: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-200 font-mono text-sm"
                  />
                ) : (
                  <div className="text-lg font-bold text-slate-900 font-mono tabular-nums">
                    {formatCurrency(pendingTx.totalAmount, snapshot.shop.currency)}
                  </div>
                )}
              </div>
              <div>
                <div className="text-xs text-slate-500">
                  {pendingTx.type === 'expense' ? 'Category' : 'Customer'}
                </div>
                {isEditingDraft ? (
                  <input
                    type="text"
                    value={pendingTx.type === 'expense' ? pendingTx.expenseCategory : pendingTx.customerName}
                    onChange={(e) =>
                      pendingTx.type === 'expense'
                        ? setPendingTx({ ...pendingTx, expenseCategory: e.target.value })
                        : setPendingTx({ ...pendingTx, customerName: e.target.value })
                    }
                    className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                  />
                ) : (
                  <div className="font-medium text-slate-800 mt-0.5">
                    {pendingTx.type === 'expense'
                      ? pendingTx.expenseCategory || 'Other'
                      : pendingTx.customerName || 'Walk-in Customer'}
                    {pendingTx.isUnknownCustomer && pendingTx.customerName && (
                      <span className="block text-[11px] text-amber-700">New customer profile will be created</span>
                    )}
                  </div>
                )}
              </div>
              <div>
                <div className="text-xs text-slate-500">Payment Mode</div>
                <select
                  value={pendingTx.paymentMethod || (pendingTx.type === 'udhar_sale' ? 'credit' : 'cash')}
                  onChange={(e) =>
                    setPendingTx({ ...pendingTx, paymentMethod: e.target.value as PaymentMethod })
                  }
                  className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="credit">Udhar (Credit)</option>
                </select>
              </div>
            </div>

            {pendingTx.items.some((it) => it.isUnknownProduct) && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveNewUnknownProduct}
                  onChange={(e) => setSaveNewUnknownProduct(e.target.checked)}
                  className="w-4 h-4 accent-teal-700"
                />
                <Plus className="w-3.5 h-3.5 text-teal-700" />
                Save unknown item(s) to shop Inventory automatically
              </label>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleConfirmAndSave(false)}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isSaving ? 'Saving...' : t.actions.confirmSave}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => {
                  setPendingTx(null);
                  setDuplicateConflict(null);
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium flex items-center justify-center gap-1.5"
              >
                <XCircle className="w-4 h-4" />
                {t.actions.cancel}
              </button>
            </div>
          </div>
        )}

        {/* Duplicate Transaction Recovery Box */}
        {duplicateConflict && pendingTx && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-amber-900">{t.voice.duplicateTitle}</h4>
                <p className="text-xs text-amber-800 mt-0.5">{t.voice.duplicateDesc}</p>
                <p className="text-xs text-amber-900 font-mono mt-1.5">
                  Existing: {duplicateConflict.invoiceNumber} · {formatCurrency(duplicateConflict.totalAmount)} ·{' '}
                  {duplicateConflict.customerName || duplicateConflict.category}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleConfirmAndSave(true)}
                className="px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium"
              >
                {t.voice.saveAnyway}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuplicateConflict(null);
                  setPendingTx(null);
                }}
                className="px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-medium"
              >
                Discard Duplicate
              </button>
            </div>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Quick Sample Commands Strip */}
      <div className="px-4 py-2.5 border-t border-slate-200 bg-white">
        <div className="text-[11px] font-medium text-slate-500 mb-1.5 flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-teal-700" />
          <span>{t.voice.sampleHeading}</span>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {SAMPLE_COMMANDS.map((sample, idx) => (
            <button
              key={idx}
              type="button"
              disabled={isProcessing}
              onClick={() => processTranscript(sample.text, 1)}
              className="shrink-0 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-left transition-colors"
            >
              <div className="text-[10px] font-semibold text-teal-800">{sample.badge}</div>
              <div className="text-xs text-slate-700 max-w-[210px] truncate">{sample.text}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Voice & Text Bar */}
      <div className="p-3 sm:p-4 border-t border-slate-200 bg-white flex items-center gap-2.5">
        <button
          type="button"
          onClick={handleMicToggle}
          disabled={isProcessing || !isOnline}
          className={`min-h-[48px] min-w-[48px] px-4 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition-all shrink-0 ${
            isListening || isRecordingAudio
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-50'
          }`}
        >
          {isProcessing ? (
            <RefreshCw className="w-5 h-5 animate-spin" />
          ) : isListening || isRecordingAudio ? (
            <Square className="w-4 h-4 fill-current" />
          ) : (
            <Mic className="w-5 h-5" />
          )}
          <span className="hidden sm:inline whitespace-nowrap">
            {isProcessing
              ? t.actions.processing
              : isListening
              ? t.actions.listening
              : isRecordingAudio
              ? t.actions.recordingAudio
              : t.actions.speakNow}
          </span>
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!textInput.trim()) return;
            const val = textInput;
            setTextInput('');
            processTranscript(val, 1);
          }}
          className="flex-1 flex items-center gap-2"
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={t.voice.inputPlaceholder}
            className="w-full h-12 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <button
            type="submit"
            disabled={isProcessing || !textInput.trim()}
            aria-label="Send command"
            className="min-h-[48px] min-w-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white flex items-center justify-center shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
