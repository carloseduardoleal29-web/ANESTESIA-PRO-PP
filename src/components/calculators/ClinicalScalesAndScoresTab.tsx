import React, { useState } from 'react';
import { 
  Calculator, Activity, Droplets, Heart, ShieldAlert, 
  Sparkles, Check, Copy, AlertTriangle, Layers, Wind, Brain,
  Share2, Stethoscope, AlertCircle, CheckCircle2, ChevronRight, FileText,
  RefreshCw, Scale, Gauge, Zap, Send
} from 'lucide-react';
import { CleanNumberInput } from './CleanNumberInput';

interface ClinicalScalesAndScoresTabProps {
  initialSubTab?: 'fluids' | 'antropo' | 'hemo_gas' | 'scales';
}

export const ClinicalScalesAndScoresTab: React.FC<ClinicalScalesAndScoresTabProps> = ({ initialSubTab = 'fluids' }) => {
  const [activeSubTab, setActiveSubTab] = useState<'fluids' | 'antropo' | 'hemo_gas' | 'scales'>(initialSubTab);

  // 1. Antropometria
  const [weightKg, setWeightKg] = useState<number>(70);
  const [heightCm, setHeightCm] = useState<number>(170);
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [age, setAge] = useState<number>(45);

  // 2. Fluidos y MABL
  const [fastingHours, setFastingHours] = useState<number>(8);
  const [traumaLevel, setTraumaLevel] = useState<'min' | 'mod' | 'sev'>('mod');
  const [hctInitial, setHctInitial] = useState<number>(40);
  const [hctMinimum, setHctMinimum] = useState<number>(28);

  // 3. Hemodinamia y Gasometria Extendida
  const [sbp, setSbp] = useState<number>(120);
  const [dbp, setDbp] = useState<number>(75);
  const [cvp, setCvp] = useState<number>(6); // PVC
  const [cardiacOutput, setCardiacOutput] = useState<number>(5.0); // L/min
  const [heartRate, setHeartRate] = useState<number>(80);

  // Gasometría Arterial (ABG) & Electrólitos
  const [ph, setPh] = useState<number>(7.40);
  const [paco2, setPaco2] = useState<number>(40);
  const [hco3, setHco3] = useState<number>(24.0);
  const [baseExcess, setBaseExcess] = useState<number>(0.0);
  const [pao2, setPao2] = useState<number>(95);
  const [fio2Percent, setFio2Percent] = useState<number>(21); // %
  const [sao2Percent, setSao2Percent] = useState<number>(98);
  const [lactate, setLactate] = useState<number>(1.2); // mmol/L
  const [sodium, setSodium] = useState<number>(140); // mEq/L
  const [chloride, setChloride] = useState<number>(104); // mEq/L
  const [potassium, setPotassium] = useState<number>(4.0); // mEq/L
  const [albumin, setAlbumin] = useState<number>(4.0); // g/dL
  const [hb, setHb] = useState<number>(13.5);
  const [respAcidosisType, setRespAcidosisType] = useState<'acute' | 'chronic'>('acute');
  const [copiedGasReport, setCopiedGasReport] = useState<boolean>(false);

  // 4. Escalas de emergencia
  // qSOFA
  const [qSofaRR, setQSofaRR] = useState<boolean>(false); // FR >= 22
  const [qSofaGCS, setQSofaGCS] = useState<boolean>(false); // GCS < 15
  const [qSofaBP, setQSofaBP] = useState<boolean>(false); // PAS <= 100

  // MACOCHA
  const [macochaMallampati, setMacochaMallampati] = useState<boolean>(false); // Mallampati III/IV (5 pts)
  const [macochaSAHOS, setMacochaSAHOS] = useState<boolean>(false); // SAHOS (2 pts)
  const [macochaMobility, setMacochaMobility] = useState<boolean>(false); // Movilidad cervical reducida (1 pt)
  const [macochaMouthOpening, setMacochaMouthOpening] = useState<boolean>(false); // Apertura < 3cm (1 pt)
  const [macochaComa, setMacochaComa] = useState<boolean>(false); // Coma GCS < 8 (1 pt)
  const [macochaHypoxia, setMacochaHypoxia] = useState<boolean>(false); // Hipoxemia severa PaO2/FiO2 < 200 (1 pt)
  const [macochaNonAnesthesiologist, setMacochaNonAnesthesiologist] = useState<boolean>(false); // Operador no anestesiólogo (1 pt)

  // STOP-BANG
  const [stopSnore, setStopSnore] = useState<boolean>(false);
  const [stopTired, setStopTired] = useState<boolean>(false);
  const [stopObserved, setStopObserved] = useState<boolean>(false);
  const [stopPressure, setStopPressure] = useState<boolean>(false);
  const [stopBmiOver35, setStopBmiOver35] = useState<boolean>(false);
  const [stopAgeOver50, setStopAgeOver50] = useState<boolean>(false);
  const [stopNeckOver40, setStopNeckOver40] = useState<boolean>(false);
  const [stopMale, setStopMale] = useState<boolean>(false);

  // --- CALCULATIONS ---

  // Antropometria
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  const bsaMosteller = Math.sqrt((heightCm * weightKg) / 3600);
  const ibwDevine = gender === 'male' 
    ? 50 + 0.91 * (heightCm - 152.4)
    : 45.5 + 0.91 * (heightCm - 152.4);
  const lbwJanma = gender === 'male'
    ? (9270 * weightKg) / (6680 + 216 * bmi)
    : (9270 * weightKg) / (8780 + 244 * bmi);
  const abw = ibwDevine + 0.4 * (weightKg - ibwDevine);

  // Fluidos (Regla 4-2-1)
  let hourlyMaintenance = 0;
  if (weightKg <= 10) hourlyMaintenance = weightKg * 4;
  else if (weightKg <= 20) hourlyMaintenance = 40 + (weightKg - 10) * 2;
  else hourlyMaintenance = 60 + (weightKg - 20) * 1;

  const fastingDeficitMl = hourlyMaintenance * fastingHours;
  const hour1Deficit = Math.round(fastingDeficitMl * 0.5);
  const hour2Deficit = Math.round(fastingDeficitMl * 0.25);
  const hour3Deficit = Math.round(fastingDeficitMl * 0.25);

  const thirdSpaceRate = traumaLevel === 'min' ? 3 : traumaLevel === 'mod' ? 5 : 8;
  const thirdSpaceHourlyMl = weightKg * thirdSpaceRate;

  // MABL
  const ebvMlPerKg = bmi > 30 ? 60 : gender === 'male' ? 70 : 65;
  const totalEbv = weightKg * ebvMlPerKg;
  const hctAvg = (hctInitial + hctMinimum) / 2;
  const mablMl = Math.max(0, Math.round(totalEbv * ((hctInitial - hctMinimum) / hctAvg)));

  // Hemodinamia
  const map = Number(((sbp + 2 * dbp) / 3).toFixed(1));
  const pulsePressure = sbp - dbp;
  const shockIndex = Number((heartRate / sbp).toFixed(2));
  const modifiedShockIndex = Number((heartRate / map).toFixed(2));
  const svr = cardiacOutput > 0 ? Math.round(((map - cvp) / cardiacOutput) * 80) : 0;

  // --- GASOMETRÍA & TRASTORNOS ÁCIDO-BASE ---
  const fio2Dec = Math.max(0.21, Math.min(1.0, (fio2Percent || 21) / 100));
  const safePao2 = Math.max(1, pao2 || 1);
  const pafiKirby = Number((safePao2 / fio2Dec).toFixed(0));
  const pao2Alveolar = (760 - 47) * fio2Dec - ((paco2 || 40) / 0.8);
  const aAGradient = Number(Math.max(0, pao2Alveolar - safePao2).toFixed(1));
  const cao2 = Number(((1.34 * (hb || 13.5) * ((sao2Percent || 98) / 100)) + (0.0031 * safePao2)).toFixed(1));
  const do2 = Number((cao2 * (cardiacOutput || 5) * 10).toFixed(0));

  // 1. Estado del pH
  let phStatus: 'normal' | 'acidemia' | 'alcalemia' = 'normal';
  if (ph < 7.35) phStatus = 'acidemia';
  else if (ph > 7.45) phStatus = 'alcalemia';

  // 2. Anion Gap sérico y corrección por albúmina
  const anionGapUncorrected = Number(((sodium || 140) - ((chloride || 104) + (hco3 || 24))).toFixed(1));
  const albuminDeficit = Math.max(0, 4.0 - (albumin || 4.0));
  const anionGapCorrected = Number((anionGapUncorrected + 2.5 * albuminDeficit).toFixed(1));
  const isAnionGapHigh = anionGapCorrected > 12;

  // 3. Relación Delta-Delta (Δ AG / Δ HCO3) si AG > 12
  const deltaAG = Math.max(0, anionGapCorrected - 12);
  const deltaHCO3 = Math.max(0.1, 24 - (hco3 || 24));
  const deltaRatio = deltaHCO3 > 0 ? Number((deltaAG / deltaHCO3).toFixed(2)) : 1.0;

  // 4. Cloro Corregido (evalúa hipercloremia independiente del sodio)
  const safeNa = Math.max(100, sodium || 140);
  const correctedChloride = Number(((chloride || 104) * (140 / safeNa)).toFixed(1));
  const isHyperchloremic = correctedChloride > 106;

  // 5. Compensaciones según Reglas de Boston / Winter
  // Acidosis metabólica (Winter)
  const winterExpectedPco2 = Number(((1.5 * (hco3 || 24)) + 8).toFixed(1));
  const winterMin = Number((winterExpectedPco2 - 2).toFixed(1));
  const winterMax = Number((winterExpectedPco2 + 2).toFixed(1));

  // Alcalosis metabólica
  const metaAlkExpectedPco2 = Number((40 + 0.7 * ((hco3 || 24) - 24)).toFixed(1));
  const metaAlkMin = Number((metaAlkExpectedPco2 - 2).toFixed(1));
  const metaAlkMax = Number((metaAlkExpectedPco2 + 2).toFixed(1));

  // Acidosis respiratoria (Aguda vs Crónica)
  const respAcidDeltaPco2 = Math.max(0, (paco2 || 40) - 40);
  const expectedHco3RespAcid = respAcidosisType === 'acute'
    ? Number((24 + 1.0 * (respAcidDeltaPco2 / 10)).toFixed(1))
    : Number((24 + 3.5 * (respAcidDeltaPco2 / 10)).toFixed(1));

  // Alcalosis respiratoria (Aguda vs Crónica)
  const respAlkDeltaPco2 = Math.max(0, 40 - (paco2 || 40));
  const expectedHco3RespAlk = respAcidosisType === 'acute'
    ? Number((24 - 2.0 * (respAlkDeltaPco2 / 10)).toFixed(1))
    : Number((24 - 5.0 * (respAlkDeltaPco2 / 10)).toFixed(1));

  // 6. Henderson-Hasselbalch teórico
  const calculatedHhPh = (paco2 > 0 && hco3 > 0)
    ? Number((6.10 + Math.log10(hco3 / (0.0307 * paco2))).toFixed(2))
    : 7.40;

  // 7. Síntesis Diagnóstica Integral y Clasificación de Trastorno
  let primaryDisorder = 'Gasometría Arterial & Equilibrio Ácido-Base Normal';
  let disorderCategory: 'acidosis_metabolica' | 'acidosis_respiratoria' | 'alcalosis_metabolica' | 'alcalosis_respiratoria' | 'mixto' | 'normal' = 'normal';
  let compensationNote = 'Gasometría arterial y electrólitos dentro de límites fisiológicos normales.';
  let severityLevel: 'normal' | 'leve' | 'moderado' | 'severo' = 'normal';
  let badgeColor = 'text-emerald-400 bg-emerald-950/70 border-emerald-500/50';

  const isAcidemia = ph < 7.35;
  const isAlcalemia = ph > 7.45;
  const hasMetabolicAcidosis = hco3 < 22;
  const hasMetabolicAlkalosis = hco3 > 26;
  const hasRespiratoryAcidosis = paco2 > 45;
  const hasRespiratoryAlkalosis = paco2 < 35;

  // Detalle del Anion Gap
  const agLabel = isAnionGapHigh 
    ? `con Anion Gap Elevado (${anionGapCorrected} mEq/L)` 
    : `con Anion Gap Normal / Hiperclorémica (${anionGapCorrected} mEq/L)`;

  let deltaDetail = '';
  if (isAnionGapHigh) {
    if (deltaRatio < 0.8) deltaDetail = ' | Delta Ratio < 0.8: Sugiere Acidosis mixta (AG elevado + AG normal concomitante).';
    else if (deltaRatio > 1.2) deltaDetail = ' | Delta Ratio > 1.2: Sugiere Acidosis AG elevado + Alcalosis metabólica preexistente agregada.';
    else deltaDetail = ' | Delta Ratio 0.8 - 1.2: Acidosis pura de Anion Gap elevado.';
  }

  // --- ESCENARIOS DIAGNÓSTICOS CLÍNICOS ---

  // CASO 1: Trastorno Mixto Crítico (Compromiso dual en la misma dirección)
  if ((isAcidemia || ph <= 7.38) && hasRespiratoryAcidosis && hasMetabolicAcidosis) {
    primaryDisorder = 'Acidosis Mixta (Metabólica + Respiratoria Grave)';
    disorderCategory = 'mixto';
    severityLevel = 'severo';
    badgeColor = 'text-rose-400 bg-rose-950/80 border-rose-500';
    compensationNote = `Falla dual crítica: Hipoventilación severa (PaCO2 ${paco2} mmHg) combinada con déficit de bicarbonato (HCO3 ${hco3} mEq/L). Ausencia de compensación fisiológica efectiva. Alto riesgo de arritmias y colapso hemodinámico.${deltaDetail}`;
  } 
  else if ((isAlcalemia || ph >= 7.42) && hasRespiratoryAlkalosis && hasMetabolicAlkalosis) {
    primaryDisorder = 'Alcalosis Mixta (Metabólica + Respiratoria Grave)';
    disorderCategory = 'mixto';
    severityLevel = 'severo';
    badgeColor = 'text-purple-400 bg-purple-950/80 border-purple-500';
    compensationNote = `Hiperventilación alveolar (PaCO2 ${paco2} mmHg) combinada con exceso de bases (HCO3 ${hco3} mEq/L). Riesgo de hipocalcemia iónica aguda, vasoespasmo cerebral y arritmias.`;
  }
  // CASO 2: Acidemia manifiesta (pH < 7.35)
  else if (isAcidemia) {
    severityLevel = ph < 7.15 ? 'severo' : ph < 7.25 ? 'moderado' : 'leve';
    badgeColor = severityLevel === 'severo' ? 'text-rose-400 bg-rose-950/80 border-rose-500' : 'text-amber-400 bg-amber-950/80 border-amber-500';

    if (hasMetabolicAcidosis) {
      disorderCategory = 'acidosis_metabolica';
      if (paco2 > winterMax) {
        primaryDisorder = `Acidosis Metabólica ${agLabel} + Acidosis Respiratoria Agregada`;
        compensationNote = `Fórmula de Winter: PaCO2 esperada ${winterMin}-${winterMax} mmHg. La PaCO2 real (${paco2} mmHg) excede el límite superior, confirmando fatiga diafragmática o hipoventilación agregada.${deltaDetail}`;
      } else if (paco2 < winterMin) {
        primaryDisorder = `Acidosis Metabólica ${agLabel} + Alcalosis Respiratoria Agregada`;
        compensationNote = `Fórmula de Winter: PaCO2 esperada ${winterMin}-${winterMax} mmHg. La PaCO2 real (${paco2} mmHg) es menor a la esperada, sugiriendo hiperventilación sobreañadida (dolor, agitación, sepsis temprana).${deltaDetail}`;
      } else {
        primaryDisorder = `Acidosis Metabólica ${agLabel}`;
        compensationNote = `Compensación respiratoria adecuada por Fórmula de Winter (PaCO2 esperada: ${winterMin} - ${winterMax} mmHg, medida: ${paco2} mmHg).${deltaDetail}`;
      }
    } else if (hasRespiratoryAcidosis) {
      disorderCategory = 'acidosis_respiratoria';
      const typeLabel = respAcidosisType === 'acute' ? 'Aguda' : 'Crónica';
      const expectedHco3 = expectedHco3RespAcid;
      if (Math.abs(hco3 - expectedHco3) <= 2) {
        primaryDisorder = `Acidosis Respiratoria ${typeLabel} Pura`;
        compensationNote = `Compensación renal acorde a la respuesta ${respAcidosisType === 'acute' ? 'aguda (HCO3 esperado +1 mEq/L por cada 10 mmHg de CO2)' : 'crónica (HCO3 esperado +3.5 mEq/L por cada 10 mmHg de CO2)'}. HCO3 esperado: ~${expectedHco3} mEq/L (medido: ${hco3} mEq/L).`;
      } else if (hco3 > expectedHco3 + 2) {
        primaryDisorder = `Acidosis Respiratoria ${typeLabel} + Alcalosis Metabólica Concomitante`;
        compensationNote = `HCO3 (${hco3} mEq/L) supera el límite de compensación renal esperado (~${expectedHco3} mEq/L). Sugiere uso de diuréticos previos o retención de bicarbonato.`;
      } else {
        primaryDisorder = `Acidosis Respiratoria ${typeLabel} + Acidosis Metabólica Concomitante`;
        compensationNote = `HCO3 (${hco3} mEq/L) inferior a la compensación renal esperada (~${expectedHco3} mEq/L).`;
      }
    } else {
      primaryDisorder = `Acidemia Leve / Incipiente (${agLabel})`;
      disorderCategory = 'acidosis_metabolica';
      compensationNote = `pH bajo (${ph}) con PaCO2 y HCO3 en rangos límites. Evaluar presencia de aniones no medidos o toma de muestra venosa.`;
    }
  }
  // CASO 3: Alcalemia manifiesta (pH > 7.45)
  else if (isAlcalemia) {
    severityLevel = ph > 7.55 ? 'severo' : 'moderado';
    badgeColor = severityLevel === 'severo' ? 'text-purple-400 bg-purple-950/80 border-purple-500' : 'text-cyan-400 bg-cyan-950/80 border-cyan-500';

    if (hasMetabolicAlkalosis) {
      disorderCategory = 'alcalosis_metabolica';
      if (paco2 > metaAlkMax) {
        primaryDisorder = 'Alcalosis Metabólica + Acidosis Respiratoria Agregada';
        compensationNote = `PaCO2 esperada: ${metaAlkMin}-${metaAlkMax} mmHg. PaCO2 real (${paco2} mmHg) excede la compensación fisiológica.`;
      } else if (paco2 < metaAlkMin) {
        primaryDisorder = 'Alcalosis Metabólica + Alcalosis Respiratoria Agregada';
        compensationNote = `PaCO2 esperada: ${metaAlkMin}-${metaAlkMax} mmHg. PaCO2 real (${paco2} mmHg) inferior al rango esperado.`;
      } else {
        primaryDisorder = 'Alcalosis Metabólica Pura';
        compensationNote = `Compensación respiratoria adecuada (PaCO2 esperada: ${metaAlkMin} - ${metaAlkMax} mmHg, medida: ${paco2} mmHg).`;
      }
    } else if (hasRespiratoryAlkalosis) {
      disorderCategory = 'alcalosis_respiratoria';
      const typeLabel = respAcidosisType === 'acute' ? 'Aguda' : 'Crónica';
      const expectedHco3 = expectedHco3RespAlk;
      primaryDisorder = `Alcalosis Respiratoria ${typeLabel}`;
      compensationNote = `HCO3 esperado: ~${expectedHco3} mEq/L (medido: ${hco3} mEq/L). Común en dolor, hiperventilación mecánica en quirófano o despertar ansioso.`;
    } else {
      primaryDisorder = 'Alcalemia Leve / Límite';
      disorderCategory = 'alcalosis_respiratoria';
      compensationNote = `pH elevado (${ph}) con gases en rango límite.`;
    }
  }
  // CASO 4: pH en rango normal (7.35 a 7.45) pero con alteración gasométrica
  else {
    // Si PaCO2 > 45 y HCO3 > 26 (ambos elevados)
    if (hasRespiratoryAcidosis && hasMetabolicAlkalosis) {
      if (ph <= 7.40) {
        primaryDisorder = 'Acidosis Respiratoria Crónica Compensada';
        disorderCategory = 'acidosis_respiratoria';
        compensationNote = 'Retención renal crónica de bicarbonato que normaliza el pH (patrón clásico de EPOC / broncópatas).';
      } else {
        primaryDisorder = 'Alcalosis Metabólica con Compensación Respiratoria Completa';
        disorderCategory = 'alcalosis_metabolica';
        compensationNote = 'Hipoventilación compensatoria que logra mantener el pH en rango normal.';
      }
      severityLevel = 'moderado';
      badgeColor = 'text-blue-400 bg-blue-950/80 border-blue-500';
    }
    // Si PaCO2 < 35 y HCO3 < 22 (ambos disminuidos)
    else if (hasRespiratoryAlkalosis && hasMetabolicAcidosis) {
      if (ph <= 7.40) {
        primaryDisorder = `Acidosis Metabólica ${agLabel} Totalmente Compensada`;
        disorderCategory = 'acidosis_metabolica';
        compensationNote = `Hiperventilación respiratoria compensatoria que mantiene el pH en rango normal (PaCO2 ${paco2} mmHg, HCO3 ${hco3} mEq/L).${deltaDetail}`;
      } else {
        primaryDisorder = 'Alcalosis Respiratoria Crónica Compensada';
        disorderCategory = 'alcalosis_respiratoria';
        compensationNote = 'Excreción renal de bicarbonato que compensa la hipocapnia sostenida.';
      }
      severityLevel = 'moderado';
      badgeColor = 'text-blue-400 bg-blue-950/80 border-blue-500';
    }
    // Si solo HCO3 está bajo (< 22)
    else if (hasMetabolicAcidosis) {
      primaryDisorder = `Acidosis Metabólica ${agLabel} (pH Límite / Compensada)`;
      disorderCategory = 'acidosis_metabolica';
      severityLevel = 'moderado';
      badgeColor = 'text-amber-400 bg-amber-950/80 border-amber-500';
      compensationNote = `Consumo o pérdida de bicarbonato (HCO3 ${hco3} mEq/L) con pH en rango fisiológico (${ph}).${deltaDetail}`;
    }
    // Si solo PaCO2 está alta (> 45)
    else if (hasRespiratoryAcidosis) {
      primaryDisorder = 'Acidosis Respiratoria Incipiente / Compensada';
      disorderCategory = 'acidosis_respiratoria';
      severityLevel = 'moderado';
      badgeColor = 'text-amber-400 bg-amber-950/80 border-amber-500';
      compensationNote = `Retención de CO2 (PaCO2 ${paco2} mmHg) con pH compensado en rango normal (${ph}).`;
    }
    // Si solo HCO3 está alto (> 26)
    else if (hasMetabolicAlkalosis) {
      primaryDisorder = 'Alcalosis Metabólica Incipiente / Compensada';
      disorderCategory = 'alcalosis_metabolica';
      severityLevel = 'moderado';
      badgeColor = 'text-cyan-400 bg-cyan-950/80 border-cyan-500';
      compensationNote = `Exceso de bicarbonato (HCO3 ${hco3} mEq/L) con pH en rango fisiológico (${ph}).`;
    }
    // Si solo PaCO2 está baja (< 35)
    else if (hasRespiratoryAlkalosis) {
      primaryDisorder = 'Alcalosis Respiratoria Leve / Incipiente';
      disorderCategory = 'alcalosis_respiratoria';
      severityLevel = 'moderado';
      badgeColor = 'text-cyan-400 bg-cyan-950/80 border-cyan-500';
      compensationNote = `Hipocapnia (PaCO2 ${paco2} mmHg) con pH en rango fisiológico (${ph}).`;
    }
    // Si Anion Gap está alto (> 12) aunque pH, PaCO2 y HCO3 estén normales
    else if (isAnionGapHigh) {
      primaryDisorder = `Acidosis Metabólica Normocítica Oculta (Anion Gap Elevado: ${anionGapCorrected} mEq/L)`;
      disorderCategory = 'acidosis_metabolica';
      severityLevel = 'moderado';
      badgeColor = 'text-amber-400 bg-amber-950/80 border-amber-500';
      compensationNote = 'A pesar de pH y bicarbonato en límites normales, existe acumulación patológica de ácidos no medidos (lactato temprano, cetoácidos o uremia).';
    }
    // Únicamente si TODO es verdaderamente normal
    else {
      primaryDisorder = 'Gasometría Arterial & Equilibrio Ácido-Base Normal';
      disorderCategory = 'normal';
      severityLevel = 'normal';
      badgeColor = 'text-emerald-400 bg-emerald-950/70 border-emerald-500/50';
      compensationNote = 'Todos los parámetros (pH, PaCO2, HCO3-, Electrólitos y Anion Gap) se encuentran en rangos de referencia fisiológicos.';
    }
  }

  // 8. Déficit de Bicarbonato
  const bicarbDeficit = hco3 < 22 
    ? Math.max(0, Math.round(0.5 * (weightKg || 70) * (24 - hco3))) 
    : 0;

  // Presets rápidos
  const applyGasPreset = (presetKey: string) => {
    if (presetKey === 'normal') {
      setPh(7.40);
      setPaco2(40);
      setHco3(24.0);
      setBaseExcess(0.0);
      setPao2(95);
      setFio2Percent(21);
      setSao2Percent(98);
      setLactate(1.2);
      setSodium(140);
      setChloride(104);
      setPotassium(4.0);
      setAlbumin(4.0);
    } else if (presetKey === 'sepsis_ag') {
      setPh(7.22);
      setPaco2(28);
      setHco3(11.0);
      setBaseExcess(-14.0);
      setPao2(80);
      setFio2Percent(40);
      setSao2Percent(95);
      setLactate(5.2);
      setSodium(138);
      setChloride(100);
      setPotassium(4.6);
      setAlbumin(3.2);
    } else if (presetKey === 'ssn_hyperchlor') {
      setPh(7.26);
      setPaco2(32);
      setHco3(14.0);
      setBaseExcess(-10.0);
      setPao2(92);
      setFio2Percent(30);
      setSao2Percent(97);
      setLactate(1.1);
      setSodium(144);
      setChloride(118);
      setPotassium(3.8);
      setAlbumin(4.0);
    } else if (presetKey === 'opioid_resp_acute') {
      setPh(7.20);
      setPaco2(64);
      setHco3(25.0);
      setBaseExcess(0.5);
      setPao2(62);
      setFio2Percent(21);
      setSao2Percent(89);
      setLactate(1.3);
      setSodium(140);
      setChloride(102);
      setPotassium(4.3);
      setAlbumin(4.0);
      setRespAcidosisType('acute');
    } else if (presetKey === 'copd_chronic') {
      setPh(7.36);
      setPaco2(60);
      setHco3(34.0);
      setBaseExcess(6.5);
      setPao2(65);
      setFio2Percent(28);
      setSao2Percent(92);
      setLactate(1.2);
      setSodium(141);
      setChloride(96);
      setPotassium(4.0);
      setAlbumin(3.8);
      setRespAcidosisType('chronic');
    } else if (presetKey === 'metabolic_alk') {
      setPh(7.52);
      setPaco2(48);
      setHco3(38.0);
      setBaseExcess(12.0);
      setPao2(88);
      setFio2Percent(21);
      setSao2Percent(97);
      setLactate(1.0);
      setSodium(139);
      setChloride(88);
      setPotassium(3.0);
      setAlbumin(4.0);
    } else if (presetKey === 'resp_alk_hypervent') {
      setPh(7.54);
      setPaco2(25);
      setHco3(21.0);
      setBaseExcess(-1.0);
      setPao2(105);
      setFio2Percent(21);
      setSao2Percent(99);
      setLactate(1.0);
      setSodium(140);
      setChloride(104);
      setPotassium(3.7);
      setAlbumin(4.0);
      setRespAcidosisType('acute');
    } else if (presetKey === 'mixed_severe') {
      setPh(7.08);
      setPaco2(56);
      setHco3(14.0);
      setBaseExcess(-16.0);
      setPao2(60);
      setFio2Percent(60);
      setSao2Percent(88);
      setLactate(7.8);
      setSodium(137);
      setChloride(99);
      setPotassium(5.4);
      setAlbumin(2.8);
      setRespAcidosisType('acute');
    }
  };

  // Recomendaciones terapéuticas dinámicas según trastorno diagnosticado
  const getTherapeuticManagement = () => {
    let vent = '';
    let fluid = '';
    let bicarb = '';
    let hemo = '';

    if (disorderCategory === 'acidosis_respiratoria') {
      vent = `Incrementar ventilación alveolar inmediatamente (elevar FR o programar VC a 6-8 mL/kg peso ideal predicho). Si está en quirófano o despertar: descartar relajación neuromuscular residual (administrar Sugammadex 2-4 mg/kg o Neostigmina 0.04-0.05 mg/kg + Atropina), depresión por opioides (titular Naloxona 0.04-0.1 mg) o broncoespasmo (Salbutamol inhalado / Ipratropio).`;
      fluid = `Fluidoterapia prudente y normovolémica con cristaloides balanceados (Plasmalyte / Ringer Lactato). Evitar sobrecarga hídrica intersticial pulmonar que empeore el gradiente alvéolo-arterial.`;
      bicarb = `⛔ CONTRAINDICADO en acidosis respiratoria pura. El bicarbonato administrado se amortigua liberando CO2 y H2O: en un paciente con hipoventilación, eleva drásticamente la PaCO2 empeorando la acidosis tisular y la narcosis cerebral.`;
      hemo = `La hipercapnia aguda genera vasodilatación cerebral (riesgo de aumento de PIC) y vasoconstricción arterial pulmonar (sobrecarga de ventrículo derecho). Mantener PAM ≥ 65 mmHg y monitorizar ritmo cardíaco.`;
    } else if (disorderCategory === 'acidosis_metabolica') {
      vent = `Ajustar ventilación mecánica según Fórmula de Winter (PaCO2 esperada: ${winterMin} - ${winterMax} mmHg). Si el paciente respira espontáneamente, NO inhibir la taquipnea compensatoria de Kussmaul con sedación excesiva. En ventilación mecánica, evitar la hipoventilación para no provocar un colapso del pH.`;
      fluid = isHyperchloremic || chloride > 106
        ? `🚨 SUSPENDER SSN 0.9% DE INMEDIATO: Causa acidosis hiperclorémica por disminución de la Diferencia de Iones Fuertes (SID). Reemplazar por cristaloides balanceados (Plasmalyte o Ringer Lactato) que aportan aniones metabolizables (acetato/lactato) regeneradores de bicarbonato endógeno.`
        : `Reanimación volumétrica con cristaloides balanceados normotónicos para restaurar perfusión tisular, reducir la producción anaeróbica de lactato y facilitar el aclaramiento de ácidos metabólicos.`;
      bicarb = ph < 7.15 && hco3 < 10
        ? `INDICACIÓN FORMAL (pH < 7.15 con riesgo inminente de inestabilidad hemodinámica / arritmias). Déficit calculado: ${bicarbDeficit} mEq. Infundir únicamente el 50% (~${Math.round(bicarbDeficit / 2)} mEq) de Bicarbonato de Sodio al 8.4% diluido en infusión lenta en 30-60 min. Garantizar ventilación mecánica alveolar adecuada para espirar el CO2 generado.`
        : ph < 7.20
        ? `Uso selectivo restringido a shock refractario a catecolaminas con compromiso inotrópico. Déficit: ${bicarbDeficit} mEq. La prioridad absoluta es resolver la causa etiológica primaria (control quirúrgico de sangrado, drenaje de foco séptico o reanimación).`
        : `NO indicado con pH ≥ 7.20. La infusión de bicarbonato produce hiperosmolaridad, hipocalcemia iónica aguda y desviación de la curva de disociación hacia la izquierda (dificultad para entregar O2 a la microcirculación).`;
      hemo = `La acidemia metabólica deprime la contractilidad miocárdica y genera vasoplejía con refractariedad a catecolaminas. Iniciar Noradrenalina precoz (0.05-0.3 mcg/kg/min) si PAM < 65 mmHg (actual: ${map} mmHg). Monitorizar y corregir Calcio iónico.`;
    } else if (disorderCategory === 'alcalosis_metabolica') {
      vent = `El centro respiratorio induce hipoventilación alveolar compensatoria (retención de CO2), incrementando el riesgo de atelectasias basales e hipoxemia. Optimizar PEEP (6-8 cmH2O) y titular FiO2 para mantener saturación arterial > 92%.`;
      fluid = `Trastorno frecuentemente CLORO-SENSIBLE (pérdidas gástricas por sonda nasogástrica, vómitos, diuréticos de asa): Infundir Solución Salina al 0.9% (aporta 154 mEq/L de Cloro) para restaurar volemia y cloro, permitiendo al riñón eliminar el exceso de bicarbonato.`;
      bicarb = `⛔ Bicarbonato totalmente contraindicado. En casos refractarios graves (pH > 7.55) con sobrecarga de volumen donde no se tolere solución salina, considerar Acetazolamida (250-500 mg IV c/12h) para forzar bicarbonaturia renal.`;
      hemo = `🚨 VIGILANCIA CRÍTICA DE POTASIO Y CALCIO: La alcalosis causa captación intracelular de K+ (hipopotasemia) y aumenta la afinidad de la albúmina por el Calcio libre (hipocalcemia iónica). Infundir Cloruro de Potasio (KCl) intravenoso según requerimiento para prevenir arritmias ventriculares o tetania.`;
    } else if (disorderCategory === 'alcalosis_respiratoria') {
      vent = `Disminuir ventilación minuto: Reducir frecuencia respiratoria programada o volumen corriente en el ventilador. Si el paciente respira espontáneamente: identificar y tratar la causa de hiperventilación (analgesia multimodal intensiva para dolor agudo postquirúrgico, ansiolisis suave con Dexmedetomidina si hay agitación, y antipiréticos si hay fiebre). Descartar TEP o hipoxemia temprana.`;
      fluid = `Mantenimiento euvolémico con cristaloides balanceados. Descartar embolismo pulmonar, dolor agudo o respuesta hiperdinámica temprana a sepsis.`;
      bicarb = `⛔ Sin indicación de alcalinizantes. Monitorear electrólitos séricos.`;
      hemo = `La hipocapnia severa provoca vasoconstricción cerebral y coronaria aguda. Mantener PaCO2 en límites de seguridad (35-40 mmHg), especialmente en pacientes con traumatismo craneoencefálico o cardiopatía isquémica.`;
    } else if (disorderCategory === 'mixto') {
      vent = `🚨 EMERGENCIA DUAL: Falla combinada metabólica y respiratoria. Intubación endotraqueal precoz y ventilación mecánica invasiva con monitorización estrecha de presiones pulmonares (Presión meseta < 30 cmH2O).`;
      fluid = `Reanimación volumétrica guiada por metas dinámicas de perfusión tisular con cristaloides balanceados, evitando sobrecarga hídrica.`;
      bicarb = ph < 7.15 
        ? `Si pH crítico < 7.15 por componente metabólico masivo, considerar infusión cautelosa de Bicarbonato 8.4% (~${Math.round(bicarbDeficit / 2)} mEq) únicamente tras garantizar ventilación minuto suficiente para eliminar el CO2 generado.`
        : `Priorizar soporte orgánico y reversión de fallas primarias.`;
      hemo = `Soporte inotrópico y vasopresor precoz con Noradrenalina ± Vasopresina. Mantener PAM ≥ 65 mmHg y monitoreo continuo de gasto cardíaco y perfusión tisular.`;
    } else {
      vent = `Mantener ventilación minuto protectora estándar (volumen corriente 6-8 mL/kg peso ideal, PEEP 5-8 cmH2O, FiO2 mínima para SaO2 > 94%).`;
      fluid = `Fluidoterapia de mantenimiento perioperatorio con cristaloides balanceados a 1-2 mL/kg/h.`;
      bicarb = `No requiere intervención sobre equilibrio ácido-base. Parámetros gasométricos normales.`;
      hemo = `Mantener estabilidad hemodinámica con PAM ≥ 65 mmHg y perfusión tisular óptima.`;
    }

    return { vent, fluid, bicarb, hemo };
  };

  // Generador de informe textual completo para compartir
  const buildGasometryReportText = () => {
    const mgmt = getTherapeuticManagement();
    return `=== ANESTESIAPRO • INFORME GASOMÉTRICO Y ÁCIDO-BASE ===
Especialista: Dr. Carlos Leal | Anestesiología & Reanimación
Paciente: ${gender === 'male' ? 'Hombre' : 'Mujer'} | Peso: ${weightKg} kg

1. PARÁMETROS GASOMÉTRICOS & ELECTRÓLITOS:
   - pH: ${ph} (Ref: 7.35 - 7.45) ➔ Estado: ${phStatus.toUpperCase()} [Teórico HH: ${calculatedHhPh}]
   - PaCO2: ${paco2} mmHg (Ref: 35 - 45)
   - HCO3: ${hco3} mEq/L (Ref: 22 - 26)
   - Exceso de Base (BE): ${baseExcess} mEq/L
   - PaO2: ${pao2} mmHg | FiO2: ${fio2Percent}% | SaO2: ${sao2Percent}%
   - PaFi (Índice de Kirby): ${pafiKirby} mmHg (${pafiKirby < 100 ? 'SDRA Severo' : pafiKirby < 200 ? 'SDRA Moderado' : pafiKirby < 300 ? 'SDRA Leve' : 'Normoxemia'})
   - Gradiente Alvéolo-Arterial (A-a): ${aAGradient} mmHg
   - Lactato: ${lactate} mmol/L ${lactate > 2.0 ? '🚨 [HIPERLACTATEMIA]' : '[Normal]'}
   - Na+: ${sodium} | Cl-: ${chloride} (Corregido: ${correctedChloride}) | K+: ${potassium} mEq/L
   - Albúmina: ${albumin} g/dL
   - Anion Gap Corregido: ${anionGapCorrected} mEq/L (Ref: 8 - 12) | No corregido: ${anionGapUncorrected}
   ${isAnionGapHigh ? `- Relación Delta-Delta (Δ AG / Δ HCO3): ${deltaRatio}` : ''}

2. DIAGNÓSTICO SINDRÓMICO ÁCIDO-BASE:
   👉 ${primaryDisorder} [Severidad: ${severityLevel.toUpperCase()}]
   - Análisis fisiopatológico: ${compensationNote}

3. PERFIL HEMODINÁMICO:
   - PA: ${sbp}/${dbp} mmHg | PAM: ${map} mmHg (Meta: ≥65)
   - FC: ${heartRate} lpm | Shock Index: ${shockIndex} ${shockIndex >= 0.9 ? '🚨 [Alerta Shock]' : ''}
   - RVS: ${svr} dyn·s/cm⁵ | Gasto Cardíaco: ${cardiacOutput} L/min
   - CaO2: ${cao2} ml/dL | DO2: ${do2} ml/min

4. CONDUCTA CLÍNICA & MANEJO ANESTESIOLÓGICO / UCI (Dr. Carlos Leal):
   - 1. Vía Aérea & Ventilación: ${mgmt.vent}
   - 2. Fluidoterapia: ${mgmt.fluid}
   - 3. Bicarbonato de Sodio 8.4%: ${mgmt.bicarb}
   - 4. Hemodinamia & Perfusión: ${mgmt.hemo}

Generado en AnestesiaPro Suite Clínica`;
  };

  const handleCopyGasReport = () => {
    const text = buildGasometryReportText();
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(text);
      }
    } catch (e) {
      console.warn('Clipboard write prevented:', e);
    }
    setCopiedGasReport(true);
    setTimeout(() => setCopiedGasReport(false), 2500);
  };

  // qSOFA Score
  const qSofaScore = (qSofaRR ? 1 : 0) + (qSofaGCS ? 1 : 0) + (qSofaBP ? 1 : 0);

  // MACOCHA Score
  const macochaScore = 
    (macochaMallampati ? 5 : 0) +
    (macochaSAHOS ? 2 : 0) +
    (macochaMobility ? 1 : 0) +
    (macochaMouthOpening ? 1 : 0) +
    (macochaComa ? 1 : 0) +
    (macochaHypoxia ? 1 : 0) +
    (macochaNonAnesthesiologist ? 1 : 0);

  // STOP-BANG Score
  const stopBangScore = 
    (stopSnore ? 1 : 0) +
    (stopTired ? 1 : 0) +
    (stopObserved ? 1 : 0) +
    (stopPressure ? 1 : 0) +
    (stopBmiOver35 ? 1 : 0) +
    (stopAgeOver50 ? 1 : 0) +
    (stopNeckOver40 ? 1 : 0) +
    (stopMale ? 1 : 0);

  const mgmt = getTherapeuticManagement();

  return (
    <div className="space-y-6">
      {/* HEADER & SUBTABS */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-cyan-500/20">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-white">Calculadoras Clínicas & Escalas Críticas</h3>
            <p className="text-xs text-slate-400">Balance hídrico, MABL, gasometría con diagnóstico ácido-base (Boston/Winter/Stewart), Kirby y escalas críticas.</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveSubTab('fluids')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'fluids' ? 'bg-cyan-500 text-slate-950 font-black shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            Fluidos & Sangrado (MABL)
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('hemo_gas')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'hemo_gas' ? 'bg-cyan-500 text-slate-950 font-black shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            🫁 Gasometría & Ácido-Base
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('scales')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'scales' ? 'bg-cyan-500 text-slate-950 font-black shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            Escalas Críticas (MACOCHA/qSOFA)
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('antropo')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'antropo' ? 'bg-cyan-500 text-slate-950 font-black shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            Antropometría & Pesos
          </button>
        </div>
      </div>

      {/* 1. FLUIDS & MABL */}
      {activeSubTab === 'fluids' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h4 className="text-sm font-black text-white flex items-center gap-2">
              <Droplets className="w-4 h-4 text-cyan-400" />
              Parámetros de Fluidoterapia & Ayuno
            </h4>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Peso del Paciente (kg)</label>
                  <CleanNumberInput
                    min={1}
                    max={300}
                    value={weightKg}
                    onChange={setWeightKg}
                    suffix="kg"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Horas de Ayuno Previo</label>
                  <CleanNumberInput
                    min={0}
                    max={48}
                    step={1}
                    value={fastingHours}
                    onChange={setFastingHours}
                    suffix="horas"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Magnitud de la Cirugía (Tercer Espacio)</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setTraumaLevel('min')}
                    className={`p-2 rounded-xl text-left border text-xs font-bold transition-all cursor-pointer ${
                      traumaLevel === 'min' ? 'bg-cyan-500 text-slate-950 border-cyan-400' : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Mínima (2-4 ml/kg/h)
                    <span className="block text-[9px] font-normal opacity-80">Hernia, Oftalmo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTraumaLevel('mod')}
                    className={`p-2 rounded-xl text-left border text-xs font-bold transition-all cursor-pointer ${
                      traumaLevel === 'mod' ? 'bg-cyan-500 text-slate-950 border-cyan-400' : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Moderada (4-6 ml/kg/h)
                    <span className="block text-[9px] font-normal opacity-80">Colecistectomía, Artroplastia</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTraumaLevel('sev')}
                    className={`p-2 rounded-xl text-left border text-xs font-bold transition-all cursor-pointer ${
                      traumaLevel === 'sev' ? 'bg-cyan-500 text-slate-950 border-cyan-400' : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Severa (6-10 ml/kg/h)
                    <span className="block text-[9px] font-normal opacity-80">Laparotomía, Cardíaca</span>
                  </button>
                </div>
              </div>

              {/* MABL PARAMETERS */}
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <span className="text-[11px] font-bold text-rose-300 uppercase block">Parámetros de Pérdida Sanguínea (MABL):</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Hematocrito Inicial (%)</label>
                    <CleanNumberInput
                      min={10}
                      max={65}
                      step={1}
                      value={hctInitial}
                      onChange={setHctInitial}
                      suffix="%"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Hematocrito Mínimo Tolerado (%)</label>
                    <CleanNumberInput
                      min={10}
                      max={45}
                      step={1}
                      value={hctMinimum}
                      onChange={setHctMinimum}
                      suffix="%"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-gradient-to-br from-slate-900 to-cyan-950/30 border border-cyan-500/30 rounded-2xl p-5 space-y-4 shadow-xl">
            <span className="text-xs font-black uppercase text-cyan-400 tracking-wider block border-b border-slate-800 pb-2">
              Plan de Reposición Hídrica & MABL
            </span>

            {/* MABL DISPLAY */}
            <div className="bg-slate-950/90 border border-rose-500/30 rounded-xl p-4 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Pérdida Sanguínea Máxima Permisible (MABL)</span>
                <div className="text-3xl font-black text-rose-400 font-mono">
                  {mablMl.toLocaleString()} <span className="text-sm font-sans text-slate-300">ml</span>
                </div>
                <span className="text-[10px] text-slate-400 block pt-0.5">
                  Volemia Estimada (EBV): <strong>{totalEbv.toLocaleString()} ml</strong> ({ebvMlPerKg} ml/kg)
                </span>
              </div>
              <div className="text-right text-xs">
                <span className="px-2 py-1 rounded bg-rose-950 text-rose-300 border border-rose-500/40 text-[10px] font-bold block mb-1">
                  Límite Transfusional
                </span>
                <span className="text-[10px] text-slate-400">Hto límite: {hctMinimum}%</span>
              </div>
            </div>

            {/* FLUIDS REPLACEMENT */}
            <div className="space-y-2 text-xs">
              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 flex justify-between items-center">
                <span className="text-slate-300">Mantenimiento Basal (Regla 4-2-1):</span>
                <strong className="text-cyan-300 font-mono text-base">{hourlyMaintenance} ml/h</strong>
              </div>

              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 flex justify-between items-center">
                <span className="text-slate-300">Tercer Espacio Quirúrgico:</span>
                <strong className="text-amber-300 font-mono text-base">{thirdSpaceHourlyMl} ml/h</strong>
              </div>

              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3.5 space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Déficit por Ayuno ({fastingDeficitMl} ml en {fastingHours}h) - Esquema de Reposición:
                </span>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                    <span className="text-[9px] text-slate-400 block">1ª Hora (50%)</span>
                    <strong className="text-white font-mono">{hour1Deficit + hourlyMaintenance + thirdSpaceHourlyMl} ml</strong>
                    <span className="text-[9px] text-slate-500 block">({hour1Deficit} ml déficit)</span>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                    <span className="text-[9px] text-slate-400 block">2ª Hora (25%)</span>
                    <strong className="text-white font-mono">{hour2Deficit + hourlyMaintenance + thirdSpaceHourlyMl} ml</strong>
                    <span className="text-[9px] text-slate-500 block">({hour2Deficit} ml déficit)</span>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                    <span className="text-[9px] text-slate-400 block">3ª Hora (25%)</span>
                    <strong className="text-white font-mono">{hour3Deficit + hourlyMaintenance + thirdSpaceHourlyMl} ml</strong>
                    <span className="text-[9px] text-slate-500 block">({hour3Deficit} ml déficit)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. HEMODYNAMICS & GASOMETRY (DIAGNÓSTICO Y MANEJO ÁCIDO-BASE) */}
      {activeSubTab === 'hemo_gas' && (
        <div className="space-y-6">
          {/* QUICK PRESETS BAR */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-cyan-400">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <h4 className="text-xs font-black uppercase tracking-wider text-white">Casos Clínicos & Presets Gasométricos Rápidos:</h4>
              </div>
              <span className="text-[10px] text-slate-400">Carga inmediata de parámetros para análisis instantáneo</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyGasPreset('normal')}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-emerald-500 hover:bg-emerald-950/40 text-[11px] font-bold text-slate-300 hover:text-emerald-300 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>🟢 Normal</span>
              </button>
              <button
                type="button"
                onClick={() => applyGasPreset('sepsis_ag')}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-rose-500 hover:bg-rose-950/40 text-[11px] font-bold text-slate-300 hover:text-rose-300 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>🔥 Sepsis / Lactato (AG Elevado)</span>
              </button>
              <button
                type="button"
                onClick={() => applyGasPreset('ssn_hyperchlor')}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-amber-500 hover:bg-amber-950/40 text-[11px] font-bold text-slate-300 hover:text-amber-300 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>🧂 Acidosis Hiperclorémica (SSN 0.9%)</span>
              </button>
              <button
                type="button"
                onClick={() => applyGasPreset('opioid_resp_acute')}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-indigo-500 hover:bg-indigo-950/40 text-[11px] font-bold text-slate-300 hover:text-indigo-300 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>💉 Depresión Opioide (Resp. Aguda)</span>
              </button>
              <button
                type="button"
                onClick={() => applyGasPreset('copd_chronic')}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-blue-500 hover:bg-blue-950/40 text-[11px] font-bold text-slate-300 hover:text-blue-300 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>🫁 EPOC Compensado (Crónica)</span>
              </button>
              <button
                type="button"
                onClick={() => applyGasPreset('metabolic_alk')}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-purple-500 hover:bg-purple-950/40 text-[11px] font-bold text-slate-300 hover:text-purple-300 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>🧪 Alcalosis Metabólica (SNG/Vómitos)</span>
              </button>
              <button
                type="button"
                onClick={() => applyGasPreset('resp_alk_hypervent')}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-cyan-500 hover:bg-cyan-950/40 text-[11px] font-bold text-slate-300 hover:text-cyan-300 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>💨 Hiperventilación (Alcalosis Resp)</span>
              </button>
              <button
                type="button"
                onClick={() => applyGasPreset('mixed_severe')}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-red-600 hover:bg-red-950/50 text-[11px] font-bold text-slate-300 hover:text-red-300 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>🚨 Shock Mixto Grave</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEFT COLUMN: GASOMETRY & HEMODYNAMICS INPUTS */}
            <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-cyan-400" />
                  Gasometría Arterial & Electrólitos
                </h4>
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setRespAcidosisType('acute')}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                      respAcidosisType === 'acute' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Aguda
                  </button>
                  <button
                    type="button"
                    onClick={() => setRespAcidosisType('chronic')}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                      respAcidosisType === 'chronic' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Crónica (&gt;48h)
                  </button>
                </div>
              </div>

              {/* CORE ACID-BASE INPUTS */}
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-300 block mb-1">
                      pH Arterial
                    </label>
                    <CleanNumberInput
                      step={0.01}
                      min={6.80}
                      max={7.80}
                      value={ph}
                      onChange={setPh}
                    />
                    <span className={`text-[9px] font-bold block pt-0.5 ${
                      ph < 7.35 ? 'text-rose-400' : ph > 7.45 ? 'text-purple-400' : 'text-emerald-400'
                    }`}>
                      {ph < 7.35 ? 'Acidemia' : ph > 7.45 ? 'Alcalemia' : 'Normal'}
                    </span>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-300 block mb-1">
                      PaCO2 (mmHg)
                    </label>
                    <CleanNumberInput
                      min={10}
                      max={130}
                      value={paco2}
                      onChange={setPaco2}
                    />
                    <span className="text-[9px] text-slate-500 block pt-0.5">Ref: 35 - 45</span>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-300 block mb-1">
                      HCO3 (mEq/L)
                    </label>
                    <CleanNumberInput
                      step={0.5}
                      min={2}
                      max={60}
                      value={hco3}
                      onChange={setHco3}
                    />
                    <span className="text-[9px] text-slate-500 block pt-0.5">Ref: 22 - 26</span>
                  </div>
                </div>

                {/* Henderson-Hasselbalch Sync & Theoretical pH */}
                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-cyan-500/30 flex flex-col sm:flex-row items-center justify-between gap-2 shadow-inner">
                  <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-400">pH teórico (Henderson-Hasselbalch):</span>
                    <span className="font-mono font-black text-cyan-300 text-xs px-1.5 py-0.5 bg-cyan-950/70 border border-cyan-500/30 rounded">
                      {calculatedHhPh}
                    </span>
                    {Math.abs(ph - calculatedHhPh) >= 0.04 ? (
                      <span className="text-amber-400 text-[10px] font-bold">
                        ⚠️ Difiere de pH actual ({ph})
                      </span>
                    ) : (
                      <span className="text-emerald-400 text-[10px] font-medium">
                        ✓ Concordante con gases
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPh(calculatedHhPh)}
                    className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg bg-cyan-950 hover:bg-cyan-900 border border-cyan-400/50 text-cyan-200 hover:text-white text-[10px] font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 shadow-sm"
                  >
                    <RefreshCw className="w-3 h-3 text-cyan-400" />
                    <span>⚡ Ajustar pH a {calculatedHhPh}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-300 block mb-1">
                      Exceso Base (BE)
                    </label>
                    <CleanNumberInput
                      step={0.5}
                      min={-30}
                      max={30}
                      value={baseExcess}
                      onChange={setBaseExcess}
                      suffix="mEq/L"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-300 block mb-1">
                      PaO2 (mmHg)
                    </label>
                    <CleanNumberInput
                      min={20}
                      max={600}
                      value={pao2}
                      onChange={setPao2}
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-300 block mb-1">
                      FiO2 (%)
                    </label>
                    <CleanNumberInput
                      min={21}
                      max={100}
                      value={fio2Percent}
                      onChange={setFio2Percent}
                      suffix="%"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-300 block mb-1">
                      SaO2 (%)
                    </label>
                    <CleanNumberInput
                      min={40}
                      max={100}
                      value={sao2Percent}
                      onChange={setSao2Percent}
                      suffix="%"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-300 block mb-1 flex items-center justify-between">
                      <span>Lactato</span>
                      {lactate > 2.0 && <span className="text-[9px] text-rose-400 font-bold">ALTO</span>}
                    </label>
                    <CleanNumberInput
                      step={0.1}
                      min={0.2}
                      max={25.0}
                      value={lactate}
                      onChange={setLactate}
                      suffix="mmol/L"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-300 block mb-1">
                      Albúmina (g/dL)
                    </label>
                    <CleanNumberInput
                      step={0.1}
                      min={1.0}
                      max={6.0}
                      value={albumin}
                      onChange={setAlbumin}
                      suffix="g/dL"
                    />
                  </div>
                </div>

                {/* ELECTRÓLITOS PARA ANION GAP Y STEWART */}
                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <span className="text-[10px] font-black text-cyan-400 uppercase tracking-wider block">
                    Electrólitos Séricos (para Anion Gap & Stewart):
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Na+ (mEq/L)</label>
                      <CleanNumberInput
                        min={100}
                        max={180}
                        value={sodium}
                        onChange={setSodium}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Cl- (mEq/L)</label>
                      <CleanNumberInput
                        min={60}
                        max={140}
                        value={chloride}
                        onChange={setChloride}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">K+ (mEq/L)</label>
                      <CleanNumberInput
                        step={0.1}
                        min={1.5}
                        max={9.0}
                        value={potassium}
                        onChange={setPotassium}
                      />
                    </div>
                  </div>
                </div>

                {/* MONITOR HEMODINÁMICO */}
                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <span className="text-[10px] font-black text-rose-400 uppercase tracking-wider block">
                    Variables Hemodinámicas & Perfusión:
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">PAS (mmHg)</label>
                      <CleanNumberInput min={30} max={260} value={sbp} onChange={setSbp} />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">PAD (mmHg)</label>
                      <CleanNumberInput min={20} max={160} value={dbp} onChange={setDbp} />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">FC (lpm)</label>
                      <CleanNumberInput min={20} max={240} value={heartRate} onChange={setHeartRate} />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">PVC (mmHg)</label>
                      <CleanNumberInput min={-5} max={35} value={cvp} onChange={setCvp} />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Gasto C. (L/min)</label>
                      <CleanNumberInput step={0.1} min={0.5} max={20} value={cardiacOutput} onChange={setCardiacOutput} />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Hb (g/dL)</label>
                      <CleanNumberInput step={0.1} min={2} max={24} value={hb} onChange={setHb} suffix="g/dL" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: DIAGNOSTIC REPORT, CARDS, MANAGEMENT & SHARING */}
            <div className="lg:col-span-7 space-y-4">
              {/* PRIMARY DIAGNOSTIC CARD BANNER */}
              <div className={`border-2 rounded-2xl p-5 shadow-2xl space-y-3 transition-all ${
                severityLevel === 'severo' ? 'bg-gradient-to-br from-slate-900 via-rose-950/40 to-slate-950 border-rose-500/70 shadow-rose-950/50' :
                severityLevel === 'moderado' ? 'bg-gradient-to-br from-slate-900 via-amber-950/40 to-slate-950 border-amber-500/70 shadow-amber-950/50' :
                'bg-gradient-to-br from-slate-900 via-emerald-950/30 to-slate-950 border-emerald-500/60 shadow-emerald-950/40'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-slate-950 border border-slate-800">
                      <Stethoscope className="w-5 h-5 text-cyan-400" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                        Diagnóstico Sindrómico Ácido-Base
                      </span>
                      <h3 className="text-base sm:text-lg font-black text-white leading-tight">
                        {primaryDisorder}
                      </h3>
                    </div>
                  </div>

                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${badgeColor}`}>
                    {severityLevel === 'severo' ? '🚨 Severo / Crítico' : severityLevel === 'moderado' ? '⚠️ Moderado' : '✅ Fisiológico'}
                  </span>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed font-medium">
                  {compensationNote}
                </p>

                {/* SHARE AND COPY BUTTONS - EXACT USER REQUIREMENT */}
                <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <FileText className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Informe Clínico Completo</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyGasReport}
                      className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-200 text-xs font-bold border border-slate-700 hover:border-cyan-400 transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
                    >
                      {copiedGasReport ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400 font-black">¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Copiar Ficha</span>
                        </>
                      )}
                    </button>

                    <a
                      href={`https://api.whatsapp.com/send?text=${encodeURIComponent(buildGasometryReportText())}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-md hover:shadow-emerald-900/40"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Compartir por WhatsApp</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* PILLAR METRICS GRID */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                {/* ANION GAP CORREGIDO */}
                <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Anion Gap</span>
                    <span className="text-[9px] text-slate-500 font-mono">Ref: 8-12</span>
                  </div>
                  <strong className={`text-xl font-mono ${isAnionGapHigh ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {anionGapCorrected} <span className="text-[10px] text-slate-400">mEq/L</span>
                  </strong>
                  <span className="text-[9px] text-slate-400 block truncate">
                    {isAnionGapHigh ? 'AG Elevado (Ácidos no medidos)' : 'AG Normal (Hiperclorémico)'}
                  </span>
                </div>

                {/* RELACIÓN DELTA-DELTA */}
                <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Delta Ratio (ΔAG/ΔHCO3)</span>
                  <strong className="text-xl font-mono text-cyan-300">
                    {deltaRatio}
                  </strong>
                  <span className="text-[9px] text-slate-400 block truncate">
                    {deltaRatio < 0.8 ? 'Mixta: AG Alto + Normal' : deltaRatio > 1.2 ? 'Alcalosis Metab. Previa' : 'AG Alto Puro'}
                  </span>
                </div>

                {/* PAFI KIRBY */}
                <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Kirby (PaO2 / FiO2)</span>
                  <strong className={`text-xl font-mono ${pafiKirby < 100 ? 'text-rose-500' : pafiKirby < 200 ? 'text-rose-400' : pafiKirby < 300 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {pafiKirby} <span className="text-[10px] text-slate-400">mmHg</span>
                  </strong>
                  <span className="text-[9px] text-slate-400 block truncate">
                    {pafiKirby < 100 ? 'SDRA Severo' : pafiKirby < 200 ? 'SDRA Moderado' : pafiKirby < 300 ? 'SDRA Leve' : 'Normoxemia'}
                  </span>
                </div>

                {/* CLORO CORREGIDO */}
                <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Cloro Corregido</span>
                  <strong className={`text-xl font-mono ${isHyperchloremic ? 'text-amber-400' : 'text-slate-200'}`}>
                    {correctedChloride} <span className="text-[10px] text-slate-400">mEq/L</span>
                  </strong>
                  <span className="text-[9px] text-slate-400 block truncate">
                    {isHyperchloremic ? 'Hipercloremia activa' : 'Normal (98 - 106)'}
                  </span>
                </div>

                {/* GRADIENTE A-A */}
                <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Gradiente (A-a)</span>
                  <strong className={`text-xl font-mono ${aAGradient > 20 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {aAGradient} <span className="text-[10px] text-slate-400">mmHg</span>
                  </strong>
                  <span className="text-[9px] text-slate-400 block truncate">
                    {aAGradient > 20 ? 'Alteración V/Q o Shunt' : 'Normal (<15-20)'}
                  </span>
                </div>

                {/* DÉFICIT DE BICARBONATO */}
                <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Déficit HCO3-</span>
                  <strong className={`text-xl font-mono ${bicarbDeficit > 0 ? 'text-amber-300' : 'text-slate-400'}`}>
                    {bicarbDeficit} <span className="text-[10px] text-slate-400">mEq</span>
                  </strong>
                  <span className="text-[9px] text-slate-400 block truncate">
                    {bicarbDeficit > 0 ? 'Fórmula 0.5 × Peso × ΔHCO3' : 'Sin déficit'}
                  </span>
                </div>
              </div>

              {/* STEP BY STEP CLINICAL PHYSIOLOGY BREAKDOWN */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <h4 className="text-xs font-black uppercase text-cyan-400 tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-cyan-400" />
                  Desglose Diagnóstico Paso a Paso (Boston & Winter):
                </h4>

                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-500/40 font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <div>
                      <strong className="text-white">Estado del pH Arterial:</strong>
                      <p className="text-slate-300 text-[11px] mt-0.5">
                        {ph < 7.35 ? `Acidemia manifiesta (pH ${ph} < 7.35). Hay exceso de protones libres en plasma.` :
                         ph > 7.45 ? `Alcalemia manifiesta (pH ${ph} > 7.45). Hay disminución crítica de protones libres.` :
                         `pH dentro del rango fisiológico (${ph}). Descartar compensación completa de trastornos duales o mixtos.`}
                      </p>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-500/40 font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <div>
                      <strong className="text-white">Evaluación de Compensación Fisiológica:</strong>
                      <p className="text-slate-300 text-[11px] mt-0.5">
                        {hco3 < 22 ? `Fórmula de Winter: PaCO2 esperada = (1.5 × ${hco3}) + 8 = ${winterExpectedPco2} mmHg (rango ${winterMin} a ${winterMax} mmHg). Medida real: ${paco2} mmHg.` :
                         hco3 > 26 ? `Compensación de Alcalosis: PaCO2 esperada = 40 + 0.7 × (${hco3} - 24) = ${metaAlkExpectedPco2} mmHg (rango ${metaAlkMin} a ${metaAlkMax} mmHg). Medida real: ${paco2} mmHg.` :
                         paco2 > 45 ? `Acidosis respiratoria ${respAcidosisType === 'acute' ? 'aguda (HCO3 esperado +1 mEq/L por cada 10 mmHg CO2)' : 'crónica (HCO3 esperado +3.5 mEq/L por cada 10 mmHg CO2)'}. HCO3 esperado: ~${expectedHco3RespAcid} mEq/L (medido: ${hco3} mEq/L).` :
                         paco2 < 35 ? `Alcalosis respiratoria ${respAcidosisType === 'acute' ? 'aguda' : 'crónica'}. HCO3 esperado: ~${expectedHco3RespAlk} mEq/L (medido: ${hco3} mEq/L).` :
                         'Tanto PaCO2 como HCO3 se encuentran en rangos de normalidad.'}
                      </p>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-500/40 font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <div>
                      <strong className="text-white">Anion Gap & Cloro Corregido:</strong>
                      <p className="text-slate-300 text-[11px] mt-0.5">
                        AG no corregido: {anionGapUncorrected} mEq/L. Corregido por albúmina ({albumin} g/dL): <strong className="text-white">{anionGapCorrected} mEq/L</strong>. 
                        {isAnionGapHigh 
                          ? ' Hay acumulación de aniones no medidos (Lactato, cetoácidos, sulfatos o toxinas exógenas).' 
                          : ' Anion Gap normal; la caída de bicarbonato es reemplazada por cloro (acidosis hiperclorémica por SSN 0.9%, fístulas o diarrea).'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* CONDUCTA CLÍNICA & MANEJO ANESTESIOLÓGICO/UCI */}
              <div className="bg-gradient-to-br from-slate-900 via-indigo-950/30 to-slate-950 border border-indigo-500/40 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-indigo-400">
                    <Stethoscope className="w-4 h-4 text-indigo-400" />
                    <h4 className="text-xs font-black uppercase tracking-wider text-white">
                      Conducta Clínica & Manejo Terapéutico en Quirófano / UCI:
                    </h4>
                  </div>
                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border self-start sm:self-auto ${badgeColor}`}>
                    {disorderCategory === 'acidosis_metabolica' ? 'Manejo Acidosis Metabólica' :
                     disorderCategory === 'acidosis_respiratoria' ? 'Manejo Acidosis Respiratoria' :
                     disorderCategory === 'alcalosis_metabolica' ? 'Manejo Alcalosis Metabólica' :
                     disorderCategory === 'alcalosis_respiratoria' ? 'Manejo Alcalosis Respiratoria' :
                     disorderCategory === 'mixto' ? 'Manejo Trastorno Mixto Crítico' : 'Manejo Fisiológico Normal'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* VENTILACIÓN */}
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-1.5">
                    <span className="text-[10px] font-black text-cyan-300 uppercase flex items-center gap-1.5">
                      <Wind className="w-3.5 h-3.5 text-cyan-400" />
                      1. Vía Aérea & Parámetros Ventilatorios
                    </span>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {mgmt.vent}
                    </p>
                  </div>

                  {/* FLUIDOTERAPIA */}
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-1.5">
                    <span className="text-[10px] font-black text-emerald-300 uppercase flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-emerald-400" />
                      2. Fluidoterapia & Soluciones
                    </span>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {mgmt.fluid}
                    </p>
                  </div>

                  {/* BICARBONATO */}
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-1.5">
                    <span className="text-[10px] font-black text-amber-300 uppercase flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      3. Terapia con Bicarbonato de Sodio 8.4%
                    </span>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {mgmt.bicarb}
                    </p>
                  </div>

                  {/* METAS HEMODINÁMICAS */}
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-1.5">
                    <span className="text-[10px] font-black text-rose-300 uppercase flex items-center gap-1.5">
                      <Heart className="w-3.5 h-3.5 text-rose-400" />
                      4. Metas Hemodinámicas & Perfusión
                    </span>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {mgmt.hemo}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. CRITICAL SCALES (MACOCHA & qSOFA & STOP-BANG) */}
      {activeSubTab === 'scales' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* MACOCHA SCORE */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-400">
                <Wind className="w-5 h-5" />
                <h4 className="text-sm font-black text-white">Escala MACOCHA (Vía Aérea en UCI / Urgencias)</h4>
              </div>
              <span className={`text-xs font-mono font-black px-2 py-0.5 rounded ${
                macochaScore >= 3 ? 'bg-rose-950 text-rose-300 border border-rose-500/40' : 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
              }`}>
                {macochaScore} Puntos
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Predicción validada de intubación difícil en paciente crítico fuera de quirófano.
            </p>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={macochaMallampati}
                  onChange={(e) => setMacochaMallampati(e.target.checked)}
                  className="rounded text-amber-500 focus:ring-amber-400"
                />
                <span className="text-slate-300">Mallampati Clase III o IV (+5 puntos)</span>
              </label>

              <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={macochaSAHOS}
                  onChange={(e) => setMacochaSAHOS(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span className="text-slate-300">Síndrome de Apnea Obstructiva del Sueño - SAHOS (+2 puntos)</span>
              </label>

              <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={macochaMobility}
                  onChange={(e) => setMacochaMobility(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span className="text-slate-300">Movilidad de columna cervical reducida (+1 punto)</span>
              </label>

              <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={macochaMouthOpening}
                  onChange={(e) => setMacochaMouthOpening(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span className="text-slate-300">Apertura bucal reducida &lt; 3 cm (+1 punto)</span>
              </label>

              <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={macochaComa}
                  onChange={(e) => setMacochaComa(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span className="text-slate-300">Coma / Glasgow &lt; 8 (+1 punto)</span>
              </label>

              <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={macochaHypoxia}
                  onChange={(e) => setMacochaHypoxia(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span className="text-slate-300">Hipoxemia severa (PaO2/FiO2 &lt; 200 mmHg) (+1 punto)</span>
              </label>

              <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={macochaNonAnesthesiologist}
                  onChange={(e) => setMacochaNonAnesthesiologist(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span className="text-slate-300">Operador no anestesiólogo (+1 punto)</span>
              </label>
            </div>

            <div className={`p-3 rounded-xl border text-xs font-bold ${
              macochaScore >= 3 
                ? 'bg-rose-950/60 border-rose-500/40 text-rose-200' 
                : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
            }`}>
              {macochaScore >= 3 
                ? '🚨 RIESGO MUY ALTO DE INTUBACIÓN DIFÍCIL (Score ≥ 3). Preparar Videolaringoscopio, Guía Frova y plan rescate FONA.' 
                : '✓ Bajo riesgo de intubación difícil (Score < 3).'}
            </div>
          </div>

          {/* STOP-BANG & qSOFA */}
          <div className="space-y-4">
            {/* qSOFA */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-rose-400" />
                  Quick SOFA (qSOFA - Sepsis Rápida)
                </h4>
                <span className={`text-xs font-mono font-black px-2 py-0.5 rounded ${
                  qSofaScore >= 2 ? 'bg-rose-950 text-rose-300 border border-rose-500' : 'bg-slate-950 text-slate-400'
                }`}>
                  {qSofaScore} / 3 Pts
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qSofaRR}
                    onChange={(e) => setQSofaRR(e.target.checked)}
                    className="rounded text-rose-500"
                  />
                  <span className="text-slate-300">Frecuencia Respiratoria ≥ 22 rpm</span>
                </label>
                <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qSofaGCS}
                    onChange={(e) => setQSofaGCS(e.target.checked)}
                    className="rounded text-rose-500"
                  />
                  <span className="text-slate-300">Alteración del Estado Mental (Glasgow &lt; 15)</span>
                </label>
                <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qSofaBP}
                    onChange={(e) => setQSofaBP(e.target.checked)}
                    className="rounded text-rose-500"
                  />
                  <span className="text-slate-300">Presión Arterial Sistólica ≤ 100 mmHg</span>
                </label>
              </div>

              {qSofaScore >= 2 && (
                <div className="bg-rose-950/50 border border-rose-500/40 p-2.5 rounded-xl text-xs text-rose-200 font-bold">
                  🚨 Alto riesgo de desenlace adverso / Sepsis severa. Iniciar Bundle de la 1ª hora (Lactato, Hemocultivos, Antibiótico y Fluidos 30ml/kg).
                </div>
              )}
            </div>

            {/* STOP-BANG */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <Brain className="w-4 h-4 text-indigo-400" />
                  STOP-BANG (Riesgo de Apnea del Sueño)
                </h4>
                <span className={`text-xs font-mono font-black px-2 py-0.5 rounded ${
                  stopBangScore >= 5 ? 'bg-rose-950 text-rose-300 border border-rose-500' : 'bg-slate-950 text-slate-400'
                }`}>
                  {stopBangScore} / 8 Pts
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center gap-2 p-1.5 bg-slate-950 rounded-lg border border-slate-800 cursor-pointer">
                  <input type="checkbox" checked={stopSnore} onChange={(e) => setStopSnore(e.target.checked)} />
                  <span className="text-slate-300">S: Ronquido fuerte</span>
                </label>
                <label className="flex items-center gap-2 p-1.5 bg-slate-950 rounded-lg border border-slate-800 cursor-pointer">
                  <input type="checkbox" checked={stopTired} onChange={(e) => setStopTired(e.target.checked)} />
                  <span className="text-slate-300">T: Cansancio diurno</span>
                </label>
                <label className="flex items-center gap-2 p-1.5 bg-slate-950 rounded-lg border border-slate-800 cursor-pointer">
                  <input type="checkbox" checked={stopObserved} onChange={(e) => setStopObserved(e.target.checked)} />
                  <span className="text-slate-300">O: Apnea observada</span>
                </label>
                <label className="flex items-center gap-2 p-1.5 bg-slate-950 rounded-lg border border-slate-800 cursor-pointer">
                  <input type="checkbox" checked={stopPressure} onChange={(e) => setStopPressure(e.target.checked)} />
                  <span className="text-slate-300">P: Hipertensión arterial</span>
                </label>
                <label className="flex items-center gap-2 p-1.5 bg-slate-950 rounded-lg border border-slate-800 cursor-pointer">
                  <input type="checkbox" checked={stopBmiOver35} onChange={(e) => setStopBmiOver35(e.target.checked)} />
                  <span className="text-slate-300">B: IMC &gt; 35 kg/m²</span>
                </label>
                <label className="flex items-center gap-2 p-1.5 bg-slate-950 rounded-lg border border-slate-800 cursor-pointer">
                  <input type="checkbox" checked={stopAgeOver50} onChange={(e) => setStopAgeOver50(e.target.checked)} />
                  <span className="text-slate-300">A: Edad &gt; 50 años</span>
                </label>
                <label className="flex items-center gap-2 p-1.5 bg-slate-950 rounded-lg border border-slate-800 cursor-pointer">
                  <input type="checkbox" checked={stopNeckOver40} onChange={(e) => setStopNeckOver40(e.target.checked)} />
                  <span className="text-slate-300">N: Cuello &gt; 40 cm</span>
                </label>
                <label className="flex items-center gap-2 p-1.5 bg-slate-950 rounded-lg border border-slate-800 cursor-pointer">
                  <input type="checkbox" checked={stopMale} onChange={(e) => setStopMale(e.target.checked)} />
                  <span className="text-slate-300">G: Sexo Masculino</span>
                </label>
              </div>

              <div className={`p-2 rounded-lg text-[11px] font-bold ${
                stopBangScore >= 5 ? 'bg-rose-950/60 text-rose-300 border border-rose-500/30' :
                stopBangScore >= 3 ? 'bg-amber-950/60 text-amber-300 border border-amber-500/30' :
                'bg-emerald-950/60 text-emerald-300 border border-emerald-500/30'
              }`}>
                {stopBangScore >= 5 ? 'Alto Riesgo de SAHOS (Score 5-8): Mayor sensibilidad a opioides y colapso de vía aérea.' :
                 stopBangScore >= 3 ? 'Riesgo Intermedio de SAHOS (Score 3-4).' :
                 'Bajo Riesgo de SAHOS (Score 0-2).'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. ANTROPOMETRIA */}
      {activeSubTab === 'antropo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h4 className="text-sm font-black text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              Parámetros Físicos del Paciente
            </h4>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Peso Real (kg)</label>
                  <CleanNumberInput
                    min={1}
                    max={350}
                    value={weightKg}
                    onChange={setWeightKg}
                    suffix="kg"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Talla (cm)</label>
                  <CleanNumberInput
                    min={30}
                    max={250}
                    value={heightCm}
                    onChange={setHeightCm}
                    suffix="cm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Sexo Biológico</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-bold"
                  >
                    <option value="male">Masculino (♂)</option>
                    <option value="female">Femenino (♀)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Edad (Años)</label>
                  <CleanNumberInput
                    min={0}
                    max={120}
                    step={1}
                    value={age}
                    onChange={setAge}
                    suffix="años"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-gradient-to-br from-slate-900 to-cyan-950/30 border border-cyan-500/30 rounded-2xl p-5 space-y-4 shadow-xl">
            <span className="text-xs font-black uppercase text-cyan-400 tracking-wider block border-b border-slate-800 pb-2">
              Pesos Fisiológicos y Dosificación
            </span>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Índice Masa Corporal (IMC)</span>
                <strong className="text-xl font-mono text-cyan-300">{bmi.toFixed(1)} kg/m²</strong>
              </div>

              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Superficie Corporal (BSA)</span>
                <strong className="text-xl font-mono text-white">{bsaMosteller.toFixed(2)} m²</strong>
              </div>

              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Peso Ideal (Devine - IBW)</span>
                <strong className="text-xl font-mono text-emerald-400">{ibwDevine.toFixed(1)} kg</strong>
              </div>

              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Peso Magro (LBW Janmahasatian)</span>
                <strong className="text-xl font-mono text-amber-300">{lbwJanma.toFixed(1)} kg</strong>
              </div>

              <div className="col-span-2 bg-slate-950/90 border border-slate-800 rounded-xl p-3 flex justify-between items-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Peso Ajustado Anestesia (ABW):</span>
                <strong className="text-xl font-mono text-rose-300">{abw.toFixed(1)} kg</strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
