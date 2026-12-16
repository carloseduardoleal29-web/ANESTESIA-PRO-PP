import React, { useState, useEffect } from 'react';
import jsPDF from 'jspdf';
import {
  Award,
  Brain,
  Play,
  Pause,
  RotateCcw,
  Filter,
  CheckCircle,
  XCircle,
  ArrowRight,
  BookOpen,
  UserCheck,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  ClipboardList,
  Trash2,
  Clock,
  Skull,
  AlertTriangle,
  Shuffle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Stethoscope,
  HeartCrack,
  Download,
  Timer,
  CheckCircle2
} from 'lucide-react';
import { EDUCATION_CLINICAL_CASES } from '../../data/educationClinicalCases';
import { ClinicalQuestion } from '../../data/clinicalCaseBank';
import { OperatingRoomMonitor } from '../OperatingRoomMonitor';
import { orAudio } from '../../utils/orAudio';
import { getStoredUserProfile } from '../../lib/userRegistrationService';

import { isAdministratorUser, logAdminActivity, sendBrowserPushNotification, publishNewNotification } from '../../lib/statsService';

interface SelfEvalScoreRecord {
  id: string;
  doctorName: string;
  caseId: string;
  caseTitle: string;
  category: string;
  correctCount: number;
  totalQuestions: number;
  scorePercent: number;
  gradeOver20: number;
  elapsedSeconds: number;
  feedbackLevel: 'Excelencia Clínica' | 'Aprobado (Competente)' | 'Requiere Refuerzo';
  date: string;
  timestamp: number;
}

const STORAGE_EDU_EVAL_SCORES_KEY = 'anestesiapro_edu_self_eval_scores_v1';
const ADMIN_TEST_RECORDS_KEY = 'anestesiapro_admin_test_records_v1';

const loadSelfEvalScores = (): SelfEvalScoreRecord[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_EDU_EVAL_SCORES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
};

const persistSelfEvalScores = (scores: SelfEvalScoreRecord[]) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_EDU_EVAL_SCORES_KEY, JSON.stringify(scores.slice(0, 60)));
  } catch {}
};

const loadAdminTestRecords = (): SelfEvalScoreRecord[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ADMIN_TEST_RECORDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
};

const persistAdminTestRecord = (record: SelfEvalScoreRecord) => {
  if (typeof window === 'undefined') return;
  try {
    const current = loadAdminTestRecords();
    const updated = [record, ...current].slice(0, 150);
    localStorage.setItem(ADMIN_TEST_RECORDS_KEY, JSON.stringify(updated));
  } catch {}
};

export const EducationRealtimeEval: React.FC = () => {
  const isAdmin = isAdministratorUser();
  const [viewMode, setViewMode] = useState<'simulador' | 'historial' | 'admin_evals'>('simulador');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isBlindMode, setIsBlindMode] = useState<boolean>(true);
  const [answersAtEndOnly, setAnswersAtEndOnly] = useState<boolean>(true);

  const [doctorName, setDoctorName] = useState<string>(() => {
    try {
      const profile = getStoredUserProfile();
      if (profile?.fullName) return profile.fullName;
      return localStorage.getItem('anestesiapro_edu_eval_doctor_name') || 'Dr(a). Colega Evaluado';
    } catch {
      return 'Dr(a). Colega Evaluado';
    }
  });

  const [selectedCategory, setSelectedCategory] = useState<string>('TODOS');
  const [selectedCaseIdx, setSelectedCaseIdx] = useState<number>(0);

  const [currentQuestionIdx, setCurrentQuestionIdx] = useState<number>(0);
  const [selectedAnswerIdx, setSelectedAnswerIdx] = useState<number | null>(null);
  const [isAnswerLocked, setIsAnswerLocked] = useState<boolean>(false);
  const [answeredHistory, setAnsweredHistory] = useState<{
    [qId: string]: { selected: number; isCorrect: boolean; timedOut?: boolean; timeSpentSec: number };
  }>({});
  const [isCaseCompleted, setIsCaseCompleted] = useState<boolean>(false);
  const [scoresHistory, setScoresHistory] = useState<SelfEvalScoreRecord[]>(() => loadSelfEvalScores());
  const [adminTestRecords, setAdminTestRecords] = useState<SelfEvalScoreRecord[]>(() => loadAdminTestRecords());

  // Timer states
  const [timerDuration, setTimerDuration] = useState<number>(90);
  const [timeLeft, setTimeLeft] = useState<number>(90);
  const [hasTimerStarted, setHasTimerStarted] = useState<boolean>(false);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [isPatientDead, setIsPatientDead] = useState<boolean>(false);
  const [totalElapsedSec, setTotalElapsedSec] = useState<number>(0);

  const categories = ['TODOS', 'Obstetricia', 'Cardiovascular / Crisis', 'Pediatría', 'Vía Aérea', 'Neuroanestesia'];

  const filteredCases =
    selectedCategory === 'TODOS'
      ? EDUCATION_CLINICAL_CASES
      : EDUCATION_CLINICAL_CASES.filter((c) => c.category === selectedCategory);

  const currentCase = filteredCases[selectedCaseIdx] || EDUCATION_CLINICAL_CASES[0];
  const currentQuestion: ClinicalQuestion | undefined = currentCase.questions[currentQuestionIdx];

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Handle ESC key to exit fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  // Reset question timer when moving between questions/cases
  useEffect(() => {
    setTimeLeft(timerDuration);
    setIsPatientDead(false);
    setHasTimerStarted(false);
    setIsTimerRunning(false);
  }, [currentCase?.id, currentQuestionIdx, timerDuration]);

  // Live countdown interval
  useEffect(() => {
    if (!isTimerRunning || isPatientDead || isAnswerLocked || isCaseCompleted) {
      return;
    }

    const interval = setInterval(() => {
      setTotalElapsedSec((s) => s + 1);
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setIsPatientDead(true);
          setIsTimerRunning(false);

          if (currentQuestion) {
            setAnsweredHistory((prevHistory) => ({
              ...prevHistory,
              [currentQuestion.id]: {
                selected: -1,
                isCorrect: false,
                timedOut: true,
                timeSpentSec: timerDuration
              }
            }));
            setIsAnswerLocked(true);
          }

          try {
            orAudio.playFlatlineTone(4);
          } catch {}
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isTimerRunning, isPatientDead, isAnswerLocked, isCaseCompleted, currentQuestion, timerDuration]);

  const totalQuestions = currentCase.questions.length;
  const correctCount = Object.values(answeredHistory).filter((h) => h.isCorrect).length;
  const answeredCount = Object.keys(answeredHistory).length;
  const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const gradeOver20 = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 20 * 10) / 10 : 0;

  const resetCase = () => {
    setCurrentQuestionIdx(0);
    setSelectedAnswerIdx(null);
    setIsAnswerLocked(false);
    setAnsweredHistory({});
    setIsCaseCompleted(false);
    setIsPatientDead(false);
    setTimeLeft(timerDuration);
    setHasTimerStarted(false);
    setIsTimerRunning(false);
    setTotalElapsedSec(0);
  };

  const handleRandomCase = () => {
    if (filteredCases.length <= 1) return;
    let nextIdx = Math.floor(Math.random() * filteredCases.length);
    if (nextIdx === selectedCaseIdx) {
      nextIdx = (nextIdx + 1) % filteredCases.length;
    }
    setSelectedCaseIdx(nextIdx);
    resetCase();
  };

  const handlePrevCase = () => {
    setSelectedCaseIdx((selectedCaseIdx - 1 + filteredCases.length) % filteredCases.length);
    resetCase();
  };

  const handleNextCase = () => {
    setSelectedCaseIdx((selectedCaseIdx + 1) % filteredCases.length);
    resetCase();
  };

  const handleStartTimer = () => {
    setHasTimerStarted(true);
    setIsTimerRunning(true);
  };

  const handleRevivePatient = () => {
    setIsPatientDead(false);
    setTimeLeft(timerDuration);
    setSelectedAnswerIdx(null);
    setIsAnswerLocked(false);
    setHasTimerStarted(true);
    setIsTimerRunning(true);
  };

  const handleSelectAnswer = (idx: number) => {
    if (isAnswerLocked || isPatientDead) return;
    setSelectedAnswerIdx(idx);
    if (!hasTimerStarted) {
      setHasTimerStarted(true);
      setIsTimerRunning(true);
    }
  };

  const finalizeCaseAndSaveScore = (
    finalHistory: { [qId: string]: { selected: number; isCorrect: boolean; timedOut?: boolean; timeSpentSec: number } }
  ) => {
    setIsCaseCompleted(true);
    setIsTimerRunning(false);

    const finalCorrect = Object.values(finalHistory).filter((h) => h.isCorrect).length;
    const finalTotal = currentCase.questions.length;
    const finalPercent = finalTotal > 0 ? Math.round((finalCorrect / finalTotal) * 100) : 0;
    const finalGrade20 = finalTotal > 0 ? Math.round((finalCorrect / finalTotal) * 20 * 10) / 10 : 0;

    let feedback: SelfEvalScoreRecord['feedbackLevel'] = 'Requiere Refuerzo';
    if (finalPercent >= 85) {
      feedback = 'Excelencia Clínica';
    } else if (finalPercent >= 70) {
      feedback = 'Aprobado (Competente)';
    }

    const newRecord: SelfEvalScoreRecord = {
      id: `edu-eval-${Date.now()}`,
      doctorName: doctorName.trim() || 'Dr(a). Colega Evaluado',
      caseId: currentCase.id,
      caseTitle: currentCase.title,
      category: currentCase.category,
      correctCount: finalCorrect,
      totalQuestions: finalTotal,
      scorePercent: finalPercent,
      gradeOver20: finalGrade20,
      elapsedSeconds: totalElapsedSec,
      feedbackLevel: feedback,
      date: new Date().toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }),
      timestamp: Date.now()
    };

    const updated = [newRecord, ...scoresHistory];
    setScoresHistory(updated);
    persistSelfEvalScores(updated);

    persistAdminTestRecord(newRecord);
    setAdminTestRecords(loadAdminTestRecords());
    logAdminActivity(
      'explore',
      `📝 Test Clínico Completado: ${newRecord.doctorName}`,
      `Dr(a). ${newRecord.doctorName} completó "${currentCase.title}" con nota ${finalGrade20}/20 (${finalPercent}%, ${finalCorrect}/${finalTotal} aciertos) en ${formatTime(totalElapsedSec)}`
    );
  };

  const handleConfirmDecision = () => {
    if (selectedAnswerIdx === null || !currentQuestion) return;
    const isCorrect = selectedAnswerIdx === currentQuestion.correctIndex;
    const spent = Math.max(1, timerDuration - timeLeft);

    const nextHistory = {
      ...answeredHistory,
      [currentQuestion.id]: {
        selected: selectedAnswerIdx,
        isCorrect,
        timeSpentSec: spent
      }
    };
    setAnsweredHistory(nextHistory);
    setIsTimerRunning(false);

    if (!answersAtEndOnly) {
      // Immediate feedback mode
      setIsAnswerLocked(true);
      if (!isCorrect) {
        try {
          orAudio.playCriticalAlarm();
        } catch {}
      }
      return;
    }

    // "Answers at End" exam mode: lock and advance cleanly to next question or final grade + answer key
    if (currentQuestionIdx + 1 < currentCase.questions.length) {
      setCurrentQuestionIdx((prev) => prev + 1);
      setSelectedAnswerIdx(null);
      setIsAnswerLocked(false);
    } else {
      finalizeCaseAndSaveScore(nextHistory);
    }
  };

  const handleAdvanceAfterImmediateOrDeath = () => {
    if (currentQuestionIdx + 1 < currentCase.questions.length) {
      setCurrentQuestionIdx((prev) => prev + 1);
      setSelectedAnswerIdx(null);
      setIsAnswerLocked(false);
    } else {
      finalizeCaseAndSaveScore(answeredHistory);
    }
  };

  const handleDownloadSelfEvalPdf = () => {
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      let y = 16;

      // Top Header Banner
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageW, 28, 'F');
      doc.setTextColor(56, 189, 248);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.text('ANESTESIAPRO • EDUCACIÓN CONTINUA & AUTOEVALUACIÓN CLÍNICA', 14, 11);

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(13);
      doc.text('Acta de Evaluación en Tiempo Real y Solucionario', 14, 19);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.text(`Fecha: ${new Date().toLocaleDateString('es-ES')}  •  Dr. Carlos Leal`, 14, 24.5);

      y = 36;
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(14, y, pageW - 28, 22, 2, 2, 'F');
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`Médico Evaluado: ${doctorName || 'Colega Evaluado'}`, 18, y + 7);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const caseTitleLines = doc.splitTextToSize(`Caso Clínico (${currentCase.category}): ${currentCase.title}`, pageW - 92);
      doc.text(caseTitleLines, 18, y + 13);

      // Grade badge box on right
      doc.setFillColor(scorePercent >= 70 ? 16 : 225, scorePercent >= 70 ? 185 : 29, scorePercent >= 70 ? 129 : 72);
      doc.roundedRect(pageW - 64, y + 3, 46, 16, 2, 2, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(`${gradeOver20} / 20 pts`, pageW - 41, y + 10, { align: 'center' });
      doc.setFontSize(8);
      doc.text(`${scorePercent}% (${correctCount}/${totalQuestions} aciertos)`, pageW - 41, y + 16, { align: 'center' });

      y += 29;
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Respuestas del Médico y Solucionario Oficial:', 14, y);
      y += 6;

      currentCase.questions.forEach((q, idx) => {
        if (y > 250) {
          doc.addPage();
          y = 18;
        }
        const h = answeredHistory[q.id];
        const wasCorrect = h?.isCorrect;
        const userAns = h?.timedOut
          ? 'Tiempo agotado (sin respuesta)'
          : h && h.selected >= 0
            ? q.options[h.selected]
            : 'No respondida';
        const correctAns = q.options[q.correctIndex];

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(15, 23, 42);
        const promptLines = doc.splitTextToSize(`${idx + 1}. ${q.prompt}`, pageW - 28);
        doc.text(promptLines, 14, y);
        y += promptLines.length * 4.2 + 1.5;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(wasCorrect ? 5 : 190, wasCorrect ? 150 : 18, wasCorrect ? 105 : 60);
        const userLines = doc.splitTextToSize(`Tu respuesta (${wasCorrect ? 'CORRECTA' : 'INCORRECTA'}): ${userAns}`, pageW - 32);
        doc.text(userLines, 16, y);
        y += userLines.length * 3.8 + 1;

        if (!wasCorrect) {
          doc.setTextColor(5, 150, 105);
          const corrLines = doc.splitTextToSize(`Respuesta correcta: ${correctAns}`, pageW - 32);
          doc.text(corrLines, 16, y);
          y += corrLines.length * 3.8 + 1;
        }

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(71, 85, 105);
        const expLines = doc.splitTextToSize(`Fundamento: ${q.explanation}`, pageW - 32);
        doc.text(expLines, 16, y);
        y += expLines.length * 3.8 + 5;
      });

      if (y > 252) {
        doc.addPage();
        y = 18;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text('Resumen Clínico y Perla del Autor:', 14, y);
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(51, 65, 85);
      const summaryLines = doc.splitTextToSize(`${currentCase.debriefing.takeawaySummary} — Perla: ${currentCase.debriefing.authorPearls}`, pageW - 28);
      doc.text(summaryLines, 14, y);

      doc.save(`Autoevaluacion_${currentCase.id}.pdf`);
    } catch (err) {
      console.error('Error generating evaluation PDF:', err);
    }
  };

  return (
    <div
      className={`space-y-5 transition-all ${
        isFullscreen
          ? 'fixed inset-0 z-50 bg-slate-950 p-4 sm:p-6 overflow-y-auto w-full h-full max-w-full'
          : 'animate-fadeIn'
      }`}
    >
      {/* Floating exit button in Fullscreen */}
      {isFullscreen && (
        <div className="fixed top-3 right-4 z-50">
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="bg-rose-600/95 hover:bg-rose-500 text-white font-black text-xs px-4 py-2 rounded-xl shadow-2xl border border-rose-400/40 flex items-center gap-2 cursor-pointer active:scale-95 backdrop-blur-md"
          >
            <Minimize2 className="w-4 h-4" />
            <span>Salir Pantalla Completa (ESC)</span>
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-cyan-950 to-indigo-950 border border-cyan-500/40 shadow-xl text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-cyan-500/30 shrink-0">
              <Timer className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-cyan-400/20 text-cyan-300 border border-cyan-400/40">
                  ⏱️ Evaluación en Tiempo Real • Educación Continua
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Autoevaluación con Nota y Respuestas al Final
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-black text-white mt-1">
                Simulador Clínico de Anestesiología & Autoevaluación
              </h3>
              <p className="text-xs text-slate-300 mt-0.5 max-w-2xl">
                Enfrenta casos reales de quirófano con monitor multiparámetro en vivo, contador regresivo, calificación automática sobre 20 puntos y solucionario detallado al finalizar cada caso.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            <button
              type="button"
              onClick={() => setIsFullscreen(!isFullscreen)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-lg active:scale-95 ${
                isFullscreen
                  ? 'bg-rose-500 hover:bg-rose-400 text-white'
                  : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
              }`}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span>{isFullscreen ? 'Salir Pantalla Completa' : 'Pantalla Completa'}</span>
            </button>
          </div>
        </div>

        {/* Sub-nav: Simulador Activo vs Mi Historial de Notas vs Admin Monitoreo */}
        <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => setViewMode('simulador')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              viewMode === 'simulador'
                ? 'bg-cyan-400 text-slate-950 shadow-md'
                : 'bg-slate-900/80 text-slate-300 hover:text-white border border-slate-700'
            }`}
          >
            <Brain className="w-4 h-4" />
            <span>Simulador de Casos ({EDUCATION_CLINICAL_CASES.length} Casos)</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('historial')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              viewMode === 'historial'
                ? 'bg-amber-400 text-slate-950 shadow-md'
                : 'bg-slate-900/80 text-slate-300 hover:text-white border border-slate-700'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Mi Historial de Notas ({scoresHistory.length})</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setViewMode('admin_evals')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                viewMode === 'admin_evals'
                  ? 'bg-rose-500 text-white shadow-md'
                  : 'bg-slate-900/80 text-slate-300 hover:text-white border border-slate-700'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Admin: Quién hizo el Test ({adminTestRecords.length})</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={async () => {
                const title = '🩺 Nuevo Caso Clínico Interactivo';
                const msg = 'Se ha publicado un nuevo caso clínico y simulador con autoevaluación en Educación Continua. ¡Entra a resolverlo y obtener tu nota!';
                await sendBrowserPushNotification(title, msg);
                await publishNewNotification({ title, message: msg, badge: 'CASO CLÍNICO 🩺', resourceId: 'res-educacion-continua' });
                alert('¡Notificación push enviada con éxito a todos los usuarios conectados!');
              }}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-md transition-all cursor-pointer ml-auto"
            >
              <span>📢 Enviar Push de Casos Clínicos</span>
            </button>
          )}

          <a
            href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
              `🩺 *Simulador de Casos Clínicos y Autoevaluación* — AnestesiaPro\n👨‍⚕️ Biblioteca de Educación Continua del Dr. Carlos Leal.\n\n⏱️ Resuelve casos reales de quirófano con cronómetro, nota final sobre 20 y solucionario detallado.\n\n📲 Entra a resolverlo aquí: https://tinyurl.com/AnestesiaProApp`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all cursor-pointer"
            title="Compartir Simulador y Casos Clínicos por WhatsApp"
          >
            <span>💬 Compartir WhatsApp</span>
          </a>
        </div>
      </div>

      {/* VIEW 1: SIMULADOR EN TIEMPO REAL */}
      {viewMode === 'simulador' && (
        <div className="space-y-4">
          {/* Doctor ID + Exam Mode + Blind Mode bar */}
          <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-cyan-400" />
                <span>Médico en evaluación:</span>
              </span>
              <input
                type="text"
                value={doctorName}
                onChange={(e) => {
                  setDoctorName(e.target.value);
                  try {
                    localStorage.setItem('anestesiapro_edu_eval_doctor_name', e.target.value);
                  } catch {}
                }}
                placeholder="Tu nombre y apellido"
                className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setAnswersAtEndOnly(!answersAtEndOnly)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all border ${
                  answersAtEndOnly
                    ? 'bg-emerald-600/90 text-white border-emerald-400 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }`}
                title="En Modo Autoevaluación las respuestas y explicación aparecen todas juntas al terminar el caso"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{answersAtEndOnly ? 'Respuestas al Final (Examen)' : 'Feedback por Pregunta'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsBlindMode(!isBlindMode)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all border ${
                  isBlindMode
                    ? 'bg-indigo-600 text-white border-indigo-400 shadow-sm'
                    : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                }`}
              >
                {isBlindMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{isBlindMode ? 'Modo Ciego: ACTIVADO' : 'Modo Ciego: Desactivado'}</span>
              </button>
            </div>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1 mr-1 shrink-0">
              <Filter className="w-3.5 h-3.5" />
              <span>Especialidad:</span>
            </span>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setSelectedCaseIdx(0);
                  resetCase();
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-cyan-500 text-slate-950 shadow-md'
                    : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Case Selector */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl space-y-3 text-white">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex-1 space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Seleccionar Caso Clínico de Anestesiología ({filteredCases.length} Disponibles):</span>
                </label>
                <div className="relative">
                  <select
                    value={selectedCaseIdx}
                    onChange={(e) => {
                      setSelectedCaseIdx(Number(e.target.value));
                      resetCase();
                    }}
                    className="w-full bg-slate-950 border border-slate-700 hover:border-cyan-400/60 focus:border-cyan-400 text-white text-xs sm:text-sm font-bold rounded-xl px-3.5 py-2.5 pr-10 appearance-none cursor-pointer"
                  >
                    {filteredCases.map((c, idx) => {
                      const label = isBlindMode && c.blindTitle ? `[Caso ${idx + 1}] ${c.blindTitle}` : `[Caso ${idx + 1}] ${c.title}`;
                      return (
                        <option key={c.id} value={idx} className="bg-slate-950 text-white">
                          {label} • ({c.category} | {c.difficulty})
                        </option>
                      );
                    })}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-cyan-400">
                    <ChevronDown className="w-4 h-4" />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end">
                <button
                  type="button"
                  onClick={handleRandomCase}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs sm:text-sm shadow-lg flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Shuffle className="w-4 h-4" />
                  <span>Caso al Azar</span>
                </button>

                <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl p-0.5">
                  <button
                    type="button"
                    onClick={handlePrevCase}
                    className="p-2 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg cursor-pointer"
                    title="Caso Anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-[11px] font-mono text-slate-300 px-2.5 font-bold">
                    {selectedCaseIdx + 1} / {filteredCases.length}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextCase}
                    className="p-2 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg cursor-pointer"
                    title="Siguiente Caso"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Operating Room Real-time Monitor */}
          <OperatingRoomMonitor simulationCase={currentCase} isPatientDead={isPatientDead} />

          {/* Simulation Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 text-white">
            {/* Case Header & Context */}
            <div className="space-y-1.5 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-black">
                  {currentCase.category}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[11px] font-bold">
                  Nivel: {currentCase.difficulty}
                </span>
                <span className="text-xs text-slate-400">
                  Momento: <strong className="text-white">{currentCase.timeInSurgery}</strong>
                </span>
              </div>
              <h4 className="text-base sm:text-lg font-black text-white">
                {isBlindMode && !isCaseCompleted && currentCase.blindTitle ? currentCase.blindTitle : currentCase.title}
              </h4>
              <p className="text-xs text-slate-300">
                <strong>Paciente:</strong> {currentCase.patient} • <strong>Procedimiento:</strong> {currentCase.surgery}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-rose-500/30 text-xs sm:text-sm text-slate-200 leading-relaxed">
              <span className="text-rose-400 font-black flex items-center gap-1.5 mb-1">
                🚨 Escenario Clínico en Quirófano:
              </span>
              {currentCase.criticalContext}
            </div>

            {/* ACTIVE QUESTION FLOW */}
            {!isCaseCompleted && currentQuestion && (
              <div className="space-y-4 pt-1">
                {/* Countdown Clock */}
                <div
                  className={`p-4 rounded-2xl border transition-all ${
                    isPatientDead
                      ? 'bg-rose-950/85 border-rose-500 ring-2 ring-rose-500'
                      : timeLeft <= 15
                        ? 'bg-rose-950/50 border-rose-500/80 animate-pulse'
                        : timeLeft <= 30
                          ? 'bg-amber-950/35 border-amber-500/60'
                          : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                          isPatientDead
                            ? 'bg-rose-600 text-white'
                            : timeLeft <= 15
                              ? 'bg-rose-500 text-white'
                              : 'bg-cyan-500/20 border border-cyan-500/40 text-cyan-400'
                        }`}
                      >
                        {isPatientDead ? <Skull className="w-7 h-7" /> : <Clock className="w-7 h-7" />}
                      </div>

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] uppercase font-black tracking-wider px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                            ⏱️ Contador de Decisión en Tiempo Real
                          </span>
                          {!hasTimerStarted && !isPatientDead && !isAnswerLocked && (
                            <span className="text-[10px] font-black uppercase text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-500/40">
                              ⏳ Listo para iniciar
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-2.5 mt-1">
                          <span
                            className={`font-mono text-3xl sm:text-4xl font-black ${
                              isPatientDead
                                ? 'text-rose-500'
                                : timeLeft <= 15
                                  ? 'text-rose-400'
                                  : timeLeft <= 30
                                    ? 'text-amber-400'
                                    : 'text-emerald-400'
                            }`}
                          >
                            {formatTime(timeLeft)}
                          </span>
                          <span className="text-xs text-slate-400">
                            {isPatientDead
                              ? 'Tiempo agotado en esta decisión'
                              : isTimerRunning
                                ? 'Corre el tiempo en quirófano'
                                : 'Presiona Comenzar o selecciona una opción'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Presets & Play/Pause */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-0.5 text-xs font-bold">
                        {[
                          { label: '60s', value: 60 },
                          { label: '90s', value: 90 },
                          { label: '120s', value: 120 }
                        ].map((p) => (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => {
                              setTimerDuration(p.value);
                              setTimeLeft(p.value);
                              setIsPatientDead(false);
                              setHasTimerStarted(true);
                              setIsTimerRunning(true);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              timerDuration === p.value ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>

                      {!isPatientDead && !isAnswerLocked && (
                        !hasTimerStarted ? (
                          <button
                            type="button"
                            onClick={handleStartTimer}
                            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>COMENZAR</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsTimerRunning(!isTimerRunning)}
                            className="p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                            title={isTimerRunning ? 'Pausar Contador' : 'Reanudar Contador'}
                          >
                            {isTimerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 text-emerald-400 fill-current" />}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Depletion Bar */}
                  <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden mt-3 border border-slate-800">
                    <div
                      className={`h-full transition-all duration-1000 ${
                        isPatientDead
                          ? 'bg-rose-600'
                          : timeLeft <= 15
                            ? 'bg-rose-500'
                            : timeLeft <= 30
                              ? 'bg-amber-500'
                              : 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, (timeLeft / timerDuration) * 100))}%` }}
                    />
                  </div>
                </div>

                {/* Patient timeout alert */}
                {isPatientDead && (
                  <div className="p-4 rounded-2xl bg-rose-950/90 border-2 border-rose-500 space-y-3 animate-fadeIn">
                    <div className="flex items-center gap-3">
                      <Skull className="w-7 h-7 text-rose-400 shrink-0" />
                      <div>
                        <h5 className="text-sm sm:text-base font-black text-white">
                          ⏱️ ¡Tiempo Agotado en Esta Decisión!
                        </h5>
                        <p className="text-xs text-rose-200">
                          La demora superó el tiempo límite de respuesta crítica. Puedes reanimar y reintentar esta pregunta o avanzar para recibir tu nota y respuestas al final.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleRevivePatient}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <HeartCrack className="w-4 h-4" />
                        <span>Reanimar y Reintentar</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAdvanceAfterImmediateOrDeath}
                        className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>
                          {currentQuestionIdx + 1 < totalQuestions ? 'Siguiente Decisión →' : 'Finalizar y Ver Nota + Respuestas'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Progress bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span className="text-cyan-400">
                      PREGUNTA {currentQuestionIdx + 1} DE {totalQuestions}
                    </span>
                    <span>
                      Respondidas: {answeredCount} / {totalQuestions}
                    </span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div
                      className="bg-gradient-to-r from-cyan-500 to-emerald-500 h-full transition-all duration-300"
                      style={{ width: `${(currentQuestionIdx / totalQuestions) * 100}%` }}
                    />
                  </div>
                </div>

                {/* Prompt */}
                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <p className="text-sm sm:text-base font-black text-white leading-snug">
                    {currentQuestion.prompt}
                  </p>
                </div>

                {/* Options */}
                <div className="space-y-2.5">
                  {currentQuestion.options.map((opt, optIdx) => {
                    const isSelected = selectedAnswerIdx === optIdx;
                    const isCorrect = optIdx === currentQuestion.correctIndex;

                    let btnStyle = 'bg-slate-950 hover:bg-slate-800 text-slate-200 border-slate-800 cursor-pointer';
                    if (isAnswerLocked && !answersAtEndOnly) {
                      if (isCorrect) {
                        btnStyle = 'bg-emerald-950/70 border-emerald-400 text-emerald-200 ring-1 ring-emerald-400/50';
                      } else if (isSelected && !isCorrect) {
                        btnStyle = 'bg-rose-950/70 border-rose-400 text-rose-200';
                      } else {
                        btnStyle = 'bg-slate-950/30 border-slate-900 text-slate-600 opacity-60';
                      }
                    } else if (isSelected) {
                      btnStyle = 'bg-cyan-950/50 border-cyan-400 text-cyan-200 ring-2 ring-cyan-400/40';
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={isAnswerLocked || isPatientDead}
                        onClick={() => handleSelectAnswer(optIdx)}
                        className={`w-full p-3.5 rounded-xl border text-left text-xs sm:text-sm font-medium transition-all ${btnStyle}`}
                      >
                        <div className="flex items-start gap-3">
                          <span className="w-6 h-6 rounded-full border border-current flex items-center justify-center text-xs font-black shrink-0 mt-0.5">
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span className="leading-relaxed">{opt}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Confirm button or immediate feedback */}
                {!isAnswerLocked ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <span className="text-[11px] text-slate-400">
                      {answersAtEndOnly
                        ? 'Modo Autoevaluación: tu nota y las respuestas oficiales se muestran al terminar las 4 preguntas.'
                        : 'Modo Estudio: verás la explicación inmediatamente al confirmar.'}
                    </span>
                    <button
                      type="button"
                      disabled={selectedAnswerIdx === null || isPatientDead}
                      onClick={handleConfirmDecision}
                      className="bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-40 disabled:pointer-events-none text-slate-950 font-black text-xs sm:text-sm px-6 py-2.5 rounded-xl shadow-lg transition-all cursor-pointer flex items-center gap-2 active:scale-95"
                    >
                      <span>
                        {answersAtEndOnly
                          ? currentQuestionIdx + 1 < totalQuestions
                            ? 'Confirmar y Siguiente Pregunta'
                            : 'Finalizar Caso y Ver Nota + Respuestas'
                          : 'Confirmar Decisión Clínica'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  !answersAtEndOnly && (
                    <div className="space-y-3 p-4 rounded-xl bg-slate-950 border border-slate-800 animate-fadeIn">
                      <div className="flex items-center gap-2">
                        {selectedAnswerIdx === currentQuestion.correctIndex ? (
                          <span className="flex items-center gap-1.5 text-emerald-400 font-black text-xs sm:text-sm">
                            <CheckCircle className="w-5 h-5" />
                            <span>¡Conducta Correcta!</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5 text-rose-400 font-black text-xs sm:text-sm">
                            <XCircle className="w-5 h-5" />
                            <span>Conducta Subóptima</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        <strong className="text-amber-300">Fundamento: </strong>
                        {currentQuestion.explanation}
                      </p>
                      <div className="p-2.5 rounded-lg bg-slate-900 border border-amber-500/30 text-xs text-amber-200">
                        💡 <strong>Perla Clínica:</strong> {currentQuestion.keyLearningPoint}
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleAdvanceAfterImmediateOrDeath}
                          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm px-5 py-2.5 rounded-xl cursor-pointer"
                        >
                          {currentQuestionIdx + 1 < totalQuestions
                            ? 'Siguiente Pregunta →'
                            : 'Ver Nota Final y Solucionario 🏆'}
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}

            {/* END-OF-CASE GRADE & COMPLETE ANSWER KEY */}
            {isCaseCompleted && (
              <div className="space-y-4 animate-fadeIn">
                <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950/40 border-2 border-cyan-400/50 shadow-2xl space-y-5">
                  {/* Score & Grade Card */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-slate-800 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-cyan-400/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
                        <Award className="w-7 h-7" />
                      </div>
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300 block">
                          Resultado de Autoevaluación • {doctorName}
                        </span>
                        <h4 className="text-base sm:text-lg font-black text-white">{currentCase.title}</h4>
                        <p className="text-xs text-slate-400">
                          Tiempo acumulado en decisiones: <strong className="text-slate-200">{formatTime(totalElapsedSec)}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 bg-black/70 px-4 py-2.5 rounded-2xl border border-cyan-500/40 shrink-0">
                      <div className="text-center border-r border-slate-800 pr-3">
                        <span className="text-[10px] uppercase text-slate-400 font-bold block">Nota</span>
                        <span
                          className={`text-2xl sm:text-3xl font-black font-mono ${
                            gradeOver20 >= 14 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {gradeOver20}
                          <span className="text-sm text-slate-400">/20</span>
                        </span>
                      </div>
                      <div className="text-center">
                        <span className="text-xl sm:text-2xl font-black text-amber-400 font-mono block">
                          {scorePercent}%
                        </span>
                        <span className="text-[10px] text-slate-300 font-bold block">
                          {correctCount} de {totalQuestions} aciertos
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Performance Banner */}
                  {scorePercent >= 85 ? (
                    <div className="p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-500/60 flex items-center gap-3">
                      <CheckCircle className="w-6 h-6 text-emerald-400 shrink-0" />
                      <div className="text-xs">
                        <strong className="text-emerald-300 block font-black">
                          🏆 Excelencia Clínica Anestesiológica ({gradeOver20} / 20 pts)
                        </strong>
                        <span className="text-emerald-100/90">
                          Criterio diagnóstico y manejo farmacológico sobresaliente bajo presión temporal.
                        </span>
                      </div>
                    </div>
                  ) : scorePercent >= 70 ? (
                    <div className="p-3.5 rounded-xl bg-cyan-950/80 border border-cyan-500/50 flex items-center gap-3">
                      <CheckCircle className="w-6 h-6 text-cyan-400 shrink-0" />
                      <div className="text-xs">
                        <strong className="text-cyan-300 block font-black">
                          ✅ Evaluación Aprobada — Competente en Quirófano ({gradeOver20} / 20 pts)
                        </strong>
                        <span className="text-cyan-100/90">
                          Buen desempeño global. Revisa abajo el solucionario para afinar detalles farmacológicos.
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/60 flex items-center gap-3">
                      <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0" />
                      <div className="text-xs">
                        <strong className="text-rose-300 block font-black">
                          ⚠️ Requiere Refuerzo Clínico ({gradeOver20} / 20 pts)
                        </strong>
                        <span className="text-rose-100/90">
                          Revisa cuidadosamente cada pregunta y su respuesta oficial abajo antes de repetir el caso.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* COMPLETE ANSWER KEY AT THE END */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-800">
                      <h5 className="text-xs font-black text-amber-400 uppercase tracking-wider flex items-center gap-2">
                        <BookOpen className="w-4 h-4" />
                        <span>Respuestas Oficiales y Solucionario para Autoevaluación ({totalQuestions} Preguntas)</span>
                      </h5>
                    </div>

                    <div className="space-y-3">
                      {currentCase.questions.map((q, qIdx) => {
                        const history = answeredHistory[q.id];
                        const wasCorrect = history?.isCorrect;
                        const userSelectedIdx = history?.selected;
                        const correctOptionText = q.options[q.correctIndex];

                        return (
                          <div
                            key={q.id || qIdx}
                            className={`p-4 rounded-xl border ${
                              wasCorrect
                                ? 'bg-slate-950/95 border-emerald-500/40'
                                : 'bg-slate-950/95 border-rose-500/40'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5 mb-2">
                              <span className="text-xs font-black text-white flex items-start gap-2">
                                <span
                                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5 ${
                                    wasCorrect ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500 text-white'
                                  }`}
                                >
                                  {qIdx + 1}
                                </span>
                                <span>{q.prompt}</span>
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-black uppercase shrink-0 ${
                                  wasCorrect
                                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-rose-950 text-rose-300 border border-rose-500/40'
                                }`}
                              >
                                {wasCorrect ? '✓ Correcto' : history?.timedOut ? '⏱️ Tiempo Agotado' : '✗ Incorrecto'}
                              </span>
                            </div>

                            <div className="space-y-1.5 text-xs my-2">
                              {!wasCorrect && (
                                <div className="p-2 rounded-lg bg-rose-950/40 border border-rose-500/30 text-rose-300 text-[11px]">
                                  <strong>Tu elección: </strong>
                                  <span>
                                    {history?.timedOut
                                      ? 'Tiempo expirado sin seleccionar respuesta'
                                      : userSelectedIdx !== undefined && userSelectedIdx >= 0
                                        ? q.options[userSelectedIdx]
                                        : 'Sin respuesta'}
                                  </span>
                                </div>
                              )}
                              <div className="p-2 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-[11px]">
                                <strong className="text-emerald-400">🎯 Respuesta Correcta: </strong>
                                <span>{correctOptionText}</span>
                              </div>
                            </div>

                            <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300 space-y-1.5">
                              <p className="leading-relaxed text-slate-200">
                                <strong className="text-amber-300">Fundamento Clínico y Farmacología: </strong>
                                {q.explanation}
                              </p>
                              <div className="pt-1.5 border-t border-slate-800 text-cyan-300">
                                💡 <strong>Perla de Estudio:</strong> <span className="text-slate-300">{q.keyLearningPoint}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Summary & References */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <strong className="text-emerald-400 block mb-1">📋 Resumen de Conducta Clínica:</strong>
                      <p className="text-[11px] text-slate-300 leading-relaxed">{currentCase.debriefing.takeawaySummary}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                      <div>
                        <strong className="text-amber-300 block mb-0.5">📚 Referencia Oficial:</strong>
                        <p className="text-[11px] text-slate-400">{currentCase.debriefing.guidelineReference}</p>
                      </div>
                      <div className="pt-1 border-t border-slate-800">
                        <strong className="text-cyan-300 block mb-0.5">👨‍⚕️ Perla del Dr. Carlos Leal:</strong>
                        <p className="text-[11px] text-slate-300 italic">{currentCase.debriefing.authorPearls}</p>
                      </div>
                    </div>
                  </div>

                  {/* Final Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={resetCase}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Repetir Caso</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadSelfEvalPdf}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Descargar Nota y Respuestas (PDF)</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleNextCase}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer shadow-lg active:scale-95"
                    >
                      <span>Siguiente Caso de Anestesiología →</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: MI HISTORIAL DE NOTAS Y AUTOEVALUACIONES */}
      {viewMode === 'historial' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl text-white">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm sm:text-base font-black text-white">
                  Mi Historial de Autoevaluaciones y Notas
                </h4>
                <p className="text-xs text-slate-400">
                  Registro personal guardado en este dispositivo para hacer seguimiento a tu puntaje sobre 20 pts y porcentaje de aciertos.
                </p>
              </div>
            </div>

            {scoresHistory.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('¿Deseas borrar tu historial de notas de autoevaluación en este dispositivo?')) {
                    setScoresHistory([]);
                    persistSelfEvalScores([]);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-950 border border-rose-500/30 hover:bg-rose-950/40 text-rose-400 font-bold text-xs flex items-center gap-1.5 cursor-pointer self-end sm:self-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpiar Historial</span>
              </button>
            )}
          </div>

          {scoresHistory.length > 0 && (() => {
            const avg20 = (scoresHistory.reduce((acc, r) => acc + r.gradeOver20, 0) / scoresHistory.length).toFixed(1);
            const avgPct = Math.round(scoresHistory.reduce((acc, r) => acc + r.scorePercent, 0) / scoresHistory.length);
            const best20 = Math.max(...scoresHistory.map((r) => r.gradeOver20));
            const passed = scoresHistory.filter((r) => r.scorePercent >= 70).length;

            return (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-slate-950 p-3 rounded-xl border border-cyan-500/30 text-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Casos Evaluados</span>
                  <span className="text-xl font-black text-cyan-400 font-mono">{scoresHistory.length}</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-xl border border-emerald-500/30 text-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Promedio (Sobre 20)</span>
                  <span className="text-xl font-black text-emerald-400 font-mono">{avg20} / 20</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-xl border border-amber-500/30 text-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Mejor Nota</span>
                  <span className="text-xl font-black text-amber-400 font-mono">{best20} / 20</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-xl border border-indigo-500/30 text-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Promedio % ({passed} aprob.)</span>
                  <span className="text-xl font-black text-indigo-400 font-mono">{avgPct}%</span>
                </div>
              </div>
            );
          })()}

          {scoresHistory.length === 0 ? (
            <div className="text-center py-8 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5">
              <ClipboardList className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400 font-medium">Aún no has completado ningún caso clínico de autoevaluación.</p>
              <button
                type="button"
                onClick={() => setViewMode('simulador')}
                className="px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs cursor-pointer"
              >
                Iniciar Primer Caso Clínico
              </button>
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {scoresHistory.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-white font-black">{rec.doctorName}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 text-[10px] font-bold">
                        {rec.category}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">{rec.date}</span>
                    </div>
                    <p className="text-slate-300 font-medium truncate">{rec.caseTitle}</p>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                    <div className="text-right">
                      <span
                        className={`text-base font-black font-mono block ${
                          rec.scorePercent >= 85
                            ? 'text-emerald-400'
                            : rec.scorePercent >= 70
                              ? 'text-amber-400'
                              : 'text-rose-400'
                        }`}
                      >
                        {rec.gradeOver20} / 20 ({rec.scorePercent}%)
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        {rec.correctCount}/{rec.totalQuestions} aciertos • {formatTime(rec.elapsedSeconds)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: ADMIN MONITOREO DE MÉDICOS QUE HAN HECHO EL TEST */}
      {viewMode === 'admin_evals' && isAdmin && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl text-white animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm sm:text-base font-black text-white">
                  Admin: Monitoreo de Médicos que han Hecho el Test ({adminTestRecords.length} Registros)
                </h4>
                <p className="text-xs text-slate-400">
                  Como administrador, puedes ver aquí en tiempo real qué médico ha entrado, qué caso clínico resolvió, su nota sobre 20 y fecha.
                </p>
              </div>
            </div>

            {adminTestRecords.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('¿Deseas limpiar el registro de exámenes de médicos?')) {
                    localStorage.removeItem(ADMIN_TEST_RECORDS_KEY);
                    setAdminTestRecords([]);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-950 border border-rose-500/30 hover:bg-rose-950/40 text-rose-400 font-bold text-xs flex items-center gap-1.5 cursor-pointer self-end sm:self-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpiar Registros Admin</span>
              </button>
            )}
          </div>

          {adminTestRecords.length === 0 ? (
            <div className="text-center py-8 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5">
              <UserCheck className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400 font-medium">Aún no hay médicos registrados completando tests clínicos en la red.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
              {adminTestRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-cyan-300 font-black text-sm">Dr(a). {rec.doctorName}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 text-[10px] font-bold">
                        {rec.category}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 text-[10px] font-bold">
                        {rec.feedbackLevel}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">{rec.date}</span>
                    </div>
                    <p className="text-slate-200 font-bold truncate">{rec.caseTitle}</p>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                    <div className="text-right">
                      <span
                        className={`text-lg font-black font-mono block ${
                          rec.scorePercent >= 85
                            ? 'text-emerald-400'
                            : rec.scorePercent >= 70
                              ? 'text-amber-400'
                              : 'text-rose-400'
                        }`}
                      >
                        {rec.gradeOver20} / 20 ({rec.scorePercent}%)
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        {rec.correctCount}/{rec.totalQuestions} aciertos • {formatTime(rec.elapsedSeconds)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
