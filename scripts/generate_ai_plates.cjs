const fs = require("fs");
const path = require("path");
const { Resvg } = require("@resvg/resvg-js");
const { execSync } = require("child_process");

const uploadsDir = path.join(process.cwd(), "public", "uploads");
const distUploads = path.join(process.cwd(), "dist", "uploads");

// Helper to generate dot pattern
function getDotPattern() {
  let dots = "";
  for (let x = 40; x < 1000; x += 55) {
    for (let y = 40; y < 1240; y += 55) {
      dots += `<circle cx="${x}" cy="${y}" r="2" fill="#cbd5e1" opacity="0.4"/>`;
    }
  }
  return dots;
}

function cleanXml(text) {
  if (typeof text !== 'string') return text;
  return text.replace(/&(?!(amp|lt|gt|quot|apos);)/g, '&amp;');
}

// Generate an SVG plate with cohesive medical aesthetic
function renderPlateSvg(data) {
  const plateNumber = data.plateNumber;
  const badgeText = cleanXml(data.badgeText);
  const title = cleanXml(data.title);
  const subtitle = cleanXml(data.subtitle);
  const keyConceptTitle = cleanXml(data.keyConceptTitle);
  const keyConceptBadge = cleanXml(data.keyConceptBadge);
  const keyConceptText = cleanXml(data.keyConceptText);
  const centerCardBadge = cleanXml(data.centerCardBadge);
  const centerCardContentSvg = cleanXml(data.centerCardContentSvg);
  const points = (data.points || []).map(p => ({
    emoji: p.emoji,
    title: cleanXml(p.title),
    desc: cleanXml(p.desc)
  }));
  const footerCategory = cleanXml(data.footerCategory);
  const footerHighlight = cleanXml(data.footerHighlight);

  const dots = getDotPattern();

  // Render bullet points
  let pointsSvg = "";
  let currentY = 890;
  points.forEach((pt, idx) => {
    pointsSvg += `
    <g transform="translate(48, ${currentY})">
      <rect width="928" height="78" rx="16" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5" filter="url(#cardShadow)"/>
      <g transform="translate(24, 23)">
        <circle cx="16" cy="16" r="16" fill="#ecfdf5" stroke="#10b981" stroke-width="2"/>
        <path d="M 11 16 L 15 20 L 22 13" fill="none" stroke="#059669" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <text x="70" y="36" fill="#0f172a" font-family="'Liberation Sans', sans-serif" font-size="16" font-weight="900" letter-spacing="0.5">${pt.emoji} ${pt.title}:</text>
      <text x="70" y="58" fill="#334155" font-family="'Liberation Sans', sans-serif" font-size="14.5" font-weight="600">${pt.desc}</text>
    </g>
    `;
    currentY += 86;
  });

  return `<svg width="1024" height="1280" viewBox="0 0 1024 1280" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="cardShadow" x="-2%" y="-5%" width="104%" height="115%">
      <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#0f172a" flood-opacity="0.05"/>
    </filter>
    <linearGradient id="headerGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#0369a1"/>
    </linearGradient>
    <linearGradient id="centerBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0b1324"/>
      <stop offset="100%" stop-color="#040812"/>
    </linearGradient>
    <linearGradient id="glowBorder" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="50%" stop-color="#06b6d4"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </linearGradient>
  </defs>

  <!-- Canvas Background -->
  <rect width="1024" height="1280" fill="#f0f7ff"/>
  <g>${dots}</g>

  <!-- Top Navigation Badges -->
  <g transform="translate(48, 36)">
    <!-- Main Topic Pill -->
    <rect width="580" height="42" rx="21" fill="#e0f2fe" stroke="#7dd3fc" stroke-width="1.5"/>
    <text x="290" y="27" fill="#0369a1" font-family="'Liberation Sans', sans-serif" font-size="16" font-weight="900" text-anchor="middle" letter-spacing="1.2">★ ${badgeText} ★</text>

    <!-- Slide Counter Pill -->
    <rect x="828" y="0" width="100" height="42" rx="21" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
    <text x="878" y="28" fill="#0f172a" font-family="'Liberation Sans', sans-serif" font-size="19" font-weight="900" text-anchor="middle">${plateNumber} / 9</text>
  </g>

  <!-- Brand Subheader -->
  <g transform="translate(48, 96)">
    <!-- Stethoscope Icon & Text -->
    <g transform="translate(0, 0)">
      <circle cx="12" cy="14" r="8" fill="none" stroke="#0284c7" stroke-width="2.5"/>
      <path d="M 12 22 L 12 26 A 6 6 0 0 0 18 32 A 6 6 0 0 0 24 26 L 24 16" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-linecap="round"/>
      <text x="36" y="24" fill="#334155" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" letter-spacing="1">ANESTESIA PRO | GUÍAS CLÍNICAS</text>
    </g>

    <!-- Instagram Pill -->
    <g transform="translate(644, -2)">
      <rect width="284" height="34" rx="17" fill="#ffffff" stroke="#38bdf8" stroke-width="1.5"/>
      <rect x="12" y="7" width="20" height="20" rx="5" fill="none" stroke="#e11d48" stroke-width="2"/>
      <circle cx="22" cy="17" r="4.5" fill="none" stroke="#e11d48" stroke-width="1.8"/>
      <circle cx="27" cy="12" r="1.2" fill="#e11d48"/>
      <text x="40" y="23" fill="#0284c7" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" letter-spacing="1">@ANESTESIAPRO2026</text>
    </g>
  </g>

  <!-- Big Title -->
  <text x="48" y="172" fill="#0f172a" font-family="'Liberation Sans', sans-serif" font-size="34" font-weight="900" letter-spacing="-0.5">${title}</text>
  <text x="48" y="206" fill="#475569" font-family="'Liberation Sans', sans-serif" font-size="19" font-weight="700">${subtitle}</text>

  <!-- Key Concept Box -->
  <g transform="translate(48, 226)">
    <rect width="928" height="106" rx="20" fill="#f8fafc" stroke="#bae6fd" stroke-width="2" filter="url(#cardShadow)"/>
    <text x="24" y="34" fill="#c2410c" font-family="'Liberation Sans', sans-serif" font-size="14.5" font-weight="900" letter-spacing="1.5">⚡ ${keyConceptBadge}</text>
    <text x="24" y="66" fill="#0f172a" font-family="'Liberation Sans', sans-serif" font-size="20" font-weight="900">${keyConceptTitle}</text>
    <text x="24" y="92" fill="#334155" font-family="'Liberation Sans', sans-serif" font-size="15.5" font-weight="600">${keyConceptText}</text>
  </g>

  <!-- Central Visual Showcase (Dark Tech Container) -->
  <g transform="translate(252, 350)">
    <rect width="520" height="515" rx="24" fill="url(#centerBg)" stroke="url(#glowBorder)" stroke-width="3" filter="url(#cardShadow)"/>
    
    <!-- Header Pill in Visual -->
    <g transform="translate(20, 20)">
      <rect width="480" height="36" rx="18" fill="#082f49" stroke="#0284c7" stroke-width="1.5"/>
      <text x="240" y="24" fill="#38bdf8" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle" letter-spacing="1.2">✨ 🩺 ${centerCardBadge} ✨</text>
    </g>

    <!-- Inner Illustration/Chart SVG -->
    <g transform="translate(20, 70)">
      ${centerCardContentSvg}
    </g>
  </g>

  <!-- 3 Key Takeaway Cards -->
  ${pointsSvg}

  <!-- Bottom Summary / Footer Bar -->
  <g transform="translate(48, 1164)">
    <rect width="928" height="74" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.8" filter="url(#cardShadow)"/>
    <text x="28" y="28" fill="#64748b" font-family="'Liberation Sans', sans-serif" font-size="13" font-weight="900" letter-spacing="1.5">${footerCategory}</text>
    <text x="28" y="56" fill="#0284c7" font-family="'Liberation Sans', sans-serif" font-size="24" font-weight="900">${footerHighlight}</text>

    <!-- Pulse Wave Heartbeat Graphic -->
    <g transform="translate(800, 16)">
      <path d="M 0 20 L 25 20 L 35 6 L 45 36 L 55 12 L 65 24 L 75 20 L 105 20" fill="none" stroke="#0ea5e9" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  </g>
</svg>`;
}

// 8 Plates Data definitions
const plates = [
  // Placa 2: Calcular tendencias vs Gestionar el caos
  {
    plateNumber: 2,
    fileName: "1794310939541_Placa_2_calcular_tendencias_4x5.jpg",
    badgeText: "FISIOLOGÍA EN TIEMPO REAL & CAOS CLÍNICO",
    title: "¿CALCULAR TENDENCIAS O GESTIONAR EL CAOS?",
    subtitle: "Por qué un quirófano vivo no se comporta como un modelo matemático",
    keyConceptBadge: "PARADIGMA BIOLÓGICO / REALIDAD DE PABELLÓN",
    keyConceptTitle: "Hay un abismo entre predecir tendencias y dominar la emergencia.",
    keyConceptText: "La fisiología viva interactúa con variabilidad genética, sangrado masivo y reflejos vasovagales.",
    centerCardBadge: "MODELO MATEMÁTICO VS QUIRÓFANO REAL",
    centerCardContentSvg: `
      <!-- Left box: Algoritmo -->
      <g transform="translate(10, 15)">
        <rect width="215" height="340" rx="14" fill="#0f172a" stroke="#334155" stroke-width="1.5"/>
        <text x="107" y="32" fill="#38bdf8" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">ALGORITMO DIGITAL</text>
        <line x1="20" y1="45" x2="195" y2="45" stroke="#1e293b" stroke-width="1.5"/>
        <text x="20" y="80" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Población promedio</text>
        <text x="20" y="115" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Curvas gaussianas fijas</text>
        <text x="20" y="150" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Datos sin emoción</text>
        <text x="20" y="185" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Depende de sensores</text>
        <rect x="20" y="240" width="175" height="70" rx="10" fill="#0284c7" opacity="0.15" stroke="#0284c7" stroke-width="1"/>
        <text x="107" y="268" fill="#38bdf8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">CALCULA PROBABILIDAD</text>
        <text x="107" y="292" fill="#bae6fd" font-family="'Liberation Sans', sans-serif" font-size="11" font-weight="700" text-anchor="middle">Estática y Numérica</text>
      </g>

      <!-- Center VS pill -->
      <circle cx="240" cy="185" r="22" fill="#ef4444" stroke="#ffffff" stroke-width="2"/>
      <text x="240" y="192" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="15" font-weight="900" text-anchor="middle">VS</text>

      <!-- Right box: Quirófano Vivo -->
      <g transform="translate(255, 15)">
        <rect width="215" height="340" rx="14" fill="#1e1b4b" stroke="#6366f1" stroke-width="1.5"/>
        <text x="107" y="32" fill="#a5b4fc" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">QUIRÓFANO REAL</text>
        <line x1="20" y1="45" x2="195" y2="45" stroke="#312e81" stroke-width="1.5"/>
        <text x="20" y="80" fill="#e0e7ff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Hemorragia súbita</text>
        <text x="20" y="115" fill="#e0e7ff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Reflejo vasovagal</text>
        <text x="20" y="150" fill="#e0e7ff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Tracción peritoneal</text>
        <text x="20" y="185" fill="#e0e7ff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Fallo eléctrico/mecánico</text>
        <rect x="20" y="240" width="175" height="70" rx="10" fill="#10b981" opacity="0.2" stroke="#10b981" stroke-width="1"/>
        <text x="107" y="268" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">GESTIONA LA CRISIS</text>
        <text x="107" y="292" fill="#a7f3d0" font-family="'Liberation Sans', sans-serif" font-size="11" font-weight="700" text-anchor="middle">Acción Dinámica</text>
      </g>
      <text x="240" y="405" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="13" font-weight="700" text-anchor="middle">La biología nunca sigue una línea recta matemática</text>
    `,
    points: [
      { emoji: "🧬", title: "VARIABILIDAD BIOLÓGICA EXTREMA", desc: "Genética, volemia oculta, comorbilidades y respuesta idiosincrásica a fármacos." },
      { emoji: "⚡", title: "EL FACTOR QUIRÚRGICO DINÁMICO", desc: "El cirujano tracciona, desgarra o clampea: el escenario muta en una fracción de segundo." },
      { emoji: "🧠", title: "LA TOMA DE DECISIÓN CLÍNICA", desc: "El algoritmo analiza el segundo anterior; el anestesiólogo lidera y anticipa el siguiente." }
    ],
    footerCategory: "REALIDAD DE TRINCHERA QUIRÚRGICA",
    footerHighlight: "LA FISIOLOGÍA NO LEE CÓDIGO NI ES ESTÁTICA"
  },

  // Placa 3: Lo que la máquina hace con brillantez (1) - Anticipación hemodinámica
  {
    plateNumber: 3,
    fileName: "1794310939542_Placa_3_1_anticipacion_hemo_4x5.jpg",
    badgeText: "CAPACIDADES SOBRESALIENTES DE LA IA (I)",
    title: "ANTICIPACIÓN HEMODINÁMICA & ÍNDICE HPI",
    subtitle: "Detección precoz de inestabilidad minutos antes del colapso de la PAM",
    keyConceptBadge: "PREDICCIÓN ALGORÍTMICA / SISTEMA HPI",
    keyConceptTitle: "Detecta patrones sutiles hasta 15 minutos antes de la hipotensión.",
    keyConceptText: "Analiza el contorno del pulso arterial, elastancia dinámica y dP/dt a 100 Hz.",
    centerCardBadge: "MONITORIZACIÓN AVANZADA & ONDA DE PULSO",
    centerCardContentSvg: `
      <!-- Waveform graphic -->
      <g transform="translate(15, 10)">
        <rect width="450" height="180" rx="12" fill="#030712" stroke="#1e293b" stroke-width="1.5"/>
        <path d="M 20 120 Q 50 30, 80 120 T 140 120 Q 170 30, 200 120 T 260 120 Q 290 30, 320 120 T 380 120 L 430 120" fill="none" stroke="#38bdf8" stroke-width="3"/>
        <line x1="20" y1="135" x2="430" y2="135" stroke="#ef4444" stroke-width="2" stroke-dasharray="4,4"/>
        <text x="35" y="155" fill="#f87171" font-family="'Liberation Sans', sans-serif" font-size="11" font-weight="900">UMBRAL CRÍTICO DE HIPOTENSIÓN (PAM &lt; 65 mmHg)</text>
        <circle cx="200" cy="70" r="6" fill="#f59e0b"/>
        <text x="215" y="75" fill="#fbbf24" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900">HPI = 88 (Alerta Activa)</text>
      </g>

      <!-- 3 Metrics pills -->
      <g transform="translate(15, 210)">
        <rect width="140" height="85" rx="10" fill="#0f172a" stroke="#0ea5e9" stroke-width="1.5"/>
        <text x="70" y="32" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="11" font-weight="900" text-anchor="middle">ELASTANCIA</text>
        <text x="70" y="60" fill="#38bdf8" font-family="'Liberation Sans', sans-serif" font-size="20" font-weight="900" text-anchor="middle">Ea &gt; 1.4</text>
      </g>
      <g transform="translate(170, 210)">
        <rect width="140" height="85" rx="10" fill="#0f172a" stroke="#10b981" stroke-width="1.5"/>
        <text x="70" y="32" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="11" font-weight="900" text-anchor="middle">VOLUMEN SISTÓLICO</text>
        <text x="70" y="60" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="20" font-weight="900" text-anchor="middle">ΔVS &gt; 13%</text>
      </g>
      <g transform="translate(325, 210)">
        <rect width="140" height="85" rx="10" fill="#0f172a" stroke="#f59e0b" stroke-width="1.5"/>
        <text x="70" y="32" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="11" font-weight="900" text-anchor="middle">CONTRATILIDAD</text>
        <text x="70" y="60" fill="#fbbf24" font-family="'Liberation Sans', sans-serif" font-size="20" font-weight="900" text-anchor="middle">dP/dt max</text>
      </g>

      <rect x="15" y="315" width="450" height="80" rx="12" fill="#0284c7" opacity="0.2" stroke="#38bdf8" stroke-width="1.5"/>
      <text x="240" y="348" fill="#bae6fd" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">PREDICCIÓN ANTES QUE REACCIÓN</text>
      <text x="240" y="375" fill="#e0f2fe" font-family="'Liberation Sans', sans-serif" font-size="12.5" font-weight="600" text-anchor="middle">Permite iniciar vasopresores o volumen antes de lesionar órganos</text>
    `,
    points: [
      { emoji: "⏱️", title: "VENTANA TERAPÉUTICA PREVENTIVA", desc: "Avisa 5 a 15 minutos antes: previene daño renal agudo e isquemia miocárdica." },
      { emoji: "📊", title: "ANÁLISIS MULTIVARIABLE SIMULTÁNEO", desc: "Cruza compliance vascular, poscarga dinámica y contractilidad en tiempo real." },
      { emoji: "🛡️", title: "REDUCCIÓN DE FATIGA COGNITIVA", desc: "Libera al anestesiólogo del cálculo matemático repetitivo en cirugías de larga duración." }
    ],
    footerCategory: "BENEFICIO PROBADO EN ENSAYOS CLÍNICOS",
    footerHighlight: "ANTICIPA EL FENÓMENO; EL MÉDICO DECIDE LA TERAPIA"
  },

  // Placa 4: Lo que la máquina hace con brillantez (2) - Precisión farmacológica TCI y Closed-Loop
  {
    plateNumber: 4,
    fileName: "1794310939543_Placa_4_2_precision_farmaco_4x5.jpg",
    badgeText: "CAPACIDADES SOBRESALIENTES DE LA IA (II)",
    title: "PRECISIÓN FARMACOLÓGICA TCI & CLOSED-LOOP",
    subtitle: "Modelos tricompartimentales y lazo cerrado guiado por EEG/BIS cerebral",
    keyConceptBadge: "FARMACOCINÉTICA & DIANA EFECTIVA",
    keyConceptTitle: "Ajuste milimétrico de infusión basado en profundidad anestésica.",
    keyConceptText: "Modelos Eleveld, Schnider y Marsh con modulación automática en lazo cerrado.",
    centerCardBadge: "CIRCUITO CERRADO DE INFUSIÓN (CLOSED-LOOP)",
    centerCardContentSvg: `
      <!-- Diagram loop -->
      <g transform="translate(15, 10)">
        <!-- Step 1: EEG Sensor -->
        <rect x="20" y="20" width="180" height="90" rx="12" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
        <text x="110" y="52" fill="#38bdf8" font-family="'Liberation Sans', sans-serif" font-size="13" font-weight="900" text-anchor="middle">SENSOR BIS / EEG</text>
        <text x="110" y="80" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="22" font-weight="900" text-anchor="middle">BIS: 45</text>

        <!-- Arrow right -->
        <path d="M 210 65 L 260 65" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
        <polygon points="265,65 255,60 255,70" fill="#38bdf8"/>

        <!-- Step 2: Algoritmo -->
        <rect x="270" y="20" width="180" height="90" rx="12" fill="#0f172a" stroke="#10b981" stroke-width="2"/>
        <text x="360" y="52" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="13" font-weight="900" text-anchor="middle">ALGORITMO IA / PID</text>
        <text x="360" y="80" fill="#a7f3d0" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">Ce target: 2.8 µg/mL</text>

        <!-- Arrow down -->
        <path d="M 360 120 L 360 170" stroke="#10b981" stroke-width="3" stroke-linecap="round"/>
        <polygon points="360,175 355,165 365,165" fill="#10b981"/>

        <!-- Step 3: Bomba TCI -->
        <rect x="270" y="185" width="180" height="90" rx="12" fill="#0f172a" stroke="#f59e0b" stroke-width="2"/>
        <text x="360" y="217" fill="#fbbf24" font-family="'Liberation Sans', sans-serif" font-size="13" font-weight="900" text-anchor="middle">BOMBAS TCI</text>
        <text x="360" y="245" fill="#fde68a" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">Propofol + Remifentanilo</text>

        <!-- Arrow left -->
        <path d="M 260 230 L 210 230" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/>
        <polygon points="205,230 215,225 215,235" fill="#f59e0b"/>

        <!-- Step 4: Paciente -->
        <rect x="20" y="185" width="180" height="90" rx="12" fill="#0f172a" stroke="#ec4899" stroke-width="2"/>
        <text x="110" y="217" fill="#f472b6" font-family="'Liberation Sans', sans-serif" font-size="13" font-weight="900" text-anchor="middle">PACIENTE EN VIVO</text>
        <text x="110" y="245" fill="#fbcfe8" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">Estabilidad Celular</text>

        <!-- Arrow up to close loop -->
        <path d="M 110 175 L 110 125" stroke="#ec4899" stroke-width="3" stroke-linecap="round"/>
        <polygon points="110,120 105,130 115,130" fill="#ec4899"/>
      </g>

      <rect x="15" y="305" width="450" height="90" rx="12" fill="#1e1b4b" stroke="#6366f1" stroke-width="1.5"/>
      <text x="240" y="338" fill="#c7d2fe" font-family="'Liberation Sans', sans-serif" font-size="13" font-weight="900" text-anchor="middle">REDUCCIÓN DE SOBREDOSIS Y RECUPERACIÓN PRECOZ</text>
      <text x="240" y="365" fill="#e0e7ff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="600" text-anchor="middle">Hasta 30% menos fármacos y menor delirio postoperatorio (POD)</text>
    `,
    points: [
      { emoji: "🎯", title: "TITULACIÓN AUTOMÁTICA MILIMÉTRICA", desc: "Ajusta la tasa de infusión cada pocos segundos según el índice biespectral real." },
      { emoji: "⚡", title: "DESPERTAR MÁS RÁPIDO Y PRECISO", desc: "Elimina la acumulación de fármaco hipnótico y disminuye el tiempo de extubación." },
      { emoji: "👨‍⚕️", title: "SUPERVISIÓN MÉDICA VINCULANTE", desc: "El algoritmo modula la tasa, pero el especialista valida los límites de seguridad." }
    ],
    footerCategory: "EXCELENCIA NUMÉRICA Y FARMACOCINÉTICA",
    footerHighlight: "CONTROL CERRADO BAJO AUDITORÍA MÉDICA PERMANENTE"
  },

  // Placa 5: Lo que la máquina JAMÁS va a hacer (1) - Resolver el imprevisto
  {
    plateNumber: 5,
    fileName: "1794310939544_Placa_5_1_resolver_el_impre_4x5.jpg",
    badgeText: "LÍMITES INSUPERABLES DE LA TECNOLOGÍA (I)",
    title: "LO QUE LA MÁQUINA JAMÁS VA A HACER (1)",
    subtitle: "Resolver el Imprevisto: El Quirófano de Crisis y Hemorragia Masiva",
    keyConceptBadge: "PRÁCTICA QUIRÚRGICA DE CRISIS / MOTOR HUMANO",
    keyConceptTitle: "¿Qué hace la máquina cuando el monitor entra en código rojo?",
    keyConceptText: "No tiene manos, no siente el pulso ni puede clampear una arteria rota a ciegas.",
    centerCardBadge: "ANATOMÍA DEL MOMENTO CRÍTICO EN QUIRÓFANO",
    centerCardContentSvg: `
      <!-- 4 Crisis boxes -->
      <g transform="translate(15, 15)">
        <rect width="215" height="180" rx="12" fill="#18181b" stroke="#ef4444" stroke-width="2"/>
        <text x="107" y="35" fill="#ef4444" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">DESGARRO VASCULAR</text>
        <text x="20" y="70" fill="#fca5a5" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Sangrado súbito &gt; 2000 cc</text>
        <text x="20" y="100" fill="#fca5a5" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Pérdida de pulso radial</text>
        <text x="20" y="130" fill="#fca5a5" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Requiere compresión manual</text>
        <text x="107" y="165" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">❌ LA IA NO TIENE MANOS</text>
      </g>

      <g transform="translate(250, 15)">
        <rect width="215" height="180" rx="12" fill="#18181b" stroke="#f97316" stroke-width="2"/>
        <text x="107" y="35" fill="#f97316" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">VÍA AÉREA IMPREVISTA</text>
        <text x="20" y="70" fill="#fed7aa" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Edema laríngeo masivo</text>
        <text x="20" y="100" fill="#fed7aa" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Imposible ventilar / intubar</text>
        <text x="20" y="130" fill="#fed7aa" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• FONA / Cricotiroidotomía</text>
        <text x="107" y="165" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">❌ LA IA NO PUEDE OPERAR</text>
      </g>

      <g transform="translate(15, 215)">
        <rect width="215" height="180" rx="12" fill="#18181b" stroke="#eab308" stroke-width="2"/>
        <text x="107" y="35" fill="#eab308" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">FALLO ELÉCTRICO TOTAL</text>
        <text x="20" y="70" fill="#fef08a" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Apagón de monitores</text>
        <text x="20" y="100" fill="#fef08a" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Sensores desconectados</text>
        <text x="20" y="130" fill="#fef08a" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Ventilación con ambú manual</text>
        <text x="107" y="165" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">❌ LA IA SE APAGA A CERO</text>
      </g>

      <g transform="translate(250, 215)">
        <rect width="215" height="180" rx="12" fill="#18181b" stroke="#10b981" stroke-width="2"/>
        <text x="107" y="35" fill="#10b981" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">LIDERAZGO HUMANO</text>
        <text x="20" y="70" fill="#a7f3d0" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Activar protocolo de transfusión</text>
        <text x="20" y="100" fill="#a7f3d0" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Coordinar equipo de crisis</text>
        <text x="20" y="130" fill="#a7f3d0" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">• Acceso central ecoguiado</text>
        <text x="107" y="165" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">✅ EL ANESTESIÓLOGO SALVA</text>
      </g>
    `,
    points: [
      { emoji: "✋", title: "DESTREZA TÁCTIL Y PROCEDIMIENTOS VITALES", desc: "Canalizar accesos vasculares ecoguiados, colocar tubos endotraqueales y bloqueos." },
      { emoji: "📢", title: "LIDERAZGO Y GESTIÓN DE RECURSOS EN CRISIS (CRM)", desc: "Comandar al cirujano, enfermería, banco de sangre y terapia intensiva." },
      { emoji: "🛡️", title: "RESOLUCIÓN INSTANTÁNEA BAJO FUEGO", desc: "Cuando los monitores se apagan o mienten, solo el juicio humano rescata la vida." }
    ],
    footerCategory: "REALIDAD INDISCUTIBLE EN MEDICINA PERIOPERATORIA",
    footerHighlight: "EN EL COLAPSO, EL ALGORITMO SOLO MIRA; EL MÉDICO ACTÚA"
  },

  // Placa 6: Lo que la máquina JAMÁS va a hacer (2) - Juicio clínico y bioética
  {
    plateNumber: 6,
    fileName: "1794310939545_Placa_6_2_juicio_clinico_b_4x5.jpg",
    badgeText: "LÍMITES INSUPERABLES DE LA TECNOLOGÍA (II)",
    title: "LO QUE LA MÁQUINA JAMÁS VA A HACER (2)",
    subtitle: "Juicio Clínico, Bioética e Intuición de Trinchera",
    keyConceptBadge: "EL ARTE MÉDICO Y LA RELACIÓN MÉDICO-PACIENTE",
    keyConceptTitle: "Las máquinas calculan probabilidades; los médicos cuidan personas.",
    keyConceptText: "Evaluar fragilidad, temor existencial y tomar decisiones éticas complejas.",
    centerCardBadge: "LOS 3 PILARES HUMANOS IRREEMPLAZABLES",
    centerCardContentSvg: `
      <!-- 3 Pillars vertical diagram -->
      <g transform="translate(15, 10)">
        <rect width="450" height="110" rx="14" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
        <circle cx="50" cy="55" r="28" fill="#0284c7" opacity="0.3"/>
        <text x="50" y="62" fill="#38bdf8" font-family="'Liberation Sans', sans-serif" font-size="20" font-weight="900" text-anchor="middle">1</text>
        <text x="95" y="42" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="15" font-weight="900">EL 'OJO CLÍNICO' DEL EXPERTO</text>
        <text x="95" y="68" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="600">Palidez cutánea, sudoración fría, cambios sutiles en el tono muscular</text>
        <text x="95" y="88" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="600">y en el patrón de respiración no captados por electrodos numéricos.</text>
      </g>

      <g transform="translate(15, 140)">
        <rect width="450" height="110" rx="14" fill="#0f172a" stroke="#a855f7" stroke-width="2"/>
        <circle cx="50" cy="55" r="28" fill="#9333ea" opacity="0.3"/>
        <text x="50" y="62" fill="#c084fc" font-family="'Liberation Sans', sans-serif" font-size="20" font-weight="900" text-anchor="middle">2</text>
        <text x="95" y="42" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="15" font-weight="900">DECISIONES ÉTICAS Y FUTILIDAD</text>
        <text x="95" y="68" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="600">Ponderar el riesgo individual frente a la calidad de vida futura,</text>
        <text x="95" y="88" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="600">directrices anticipadas y el deseo expreso del paciente o su familia.</text>
      </g>

      <g transform="translate(15, 270)">
        <rect width="450" height="110" rx="14" fill="#0f172a" stroke="#ec4899" stroke-width="2"/>
        <circle cx="50" cy="55" r="28" fill="#db2777" opacity="0.3"/>
        <text x="50" y="62" fill="#f472b6" font-family="'Liberation Sans', sans-serif" font-size="20" font-weight="900" text-anchor="middle">3</text>
        <text x="95" y="42" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="15" font-weight="900">CALMA, COMPASIÓN Y TEMPLANZA</text>
        <text x="95" y="68" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="600">Tomar la mano de una persona aterrorizada antes de la inducción,</text>
        <text x="95" y="88" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="600">transmitir paz con la mirada y asumir la responsabilidad legal plena.</text>
      </g>
    `,
    points: [
      { emoji: "👁️", title: "INTEGRACIÓN HOLÍSTICA DEL ENTORNO", desc: "El anestesiólogo lee el rostro del cirujano, la tensión del quirófano y el contexto." },
      { emoji: "⚖️", title: "RESPONSABILIDAD JURÍDICA Y MORAL", desc: "Ningún tribunal juzgará a un algoritmo; el médico es quien responde por el paciente." },
      { emoji: "🤝", title: "CONEXIÓN HUMANA INSUSTITUIBLE", desc: "La empatía, la confianza y el consuelo no pueden ser emulados por ninguna red neuronal." }
    ],
    footerCategory: "PRINCIPIO FUNDAMENTAL DE LA MEDICINA",
    footerHighlight: "LA ÉTICA, EL CORAJE Y LA COMPASIÓN NO SE PROGRAMAN"
  },

  // Placa 7: Matriz comparativa - Ventajas vs Desventajas
  {
    plateNumber: 7,
    fileName: "1794310939546_Placa_7_ventajas_vs_desvent_4x5.jpg",
    badgeText: "MATRIZ DE COMPETENCIAS QUIRÚRGICAS",
    title: "MATRIZ COMPARATIVA: IA VS ANESTESIÓLOGO",
    subtitle: "Diferenciación rigurosa de capacidades, roles y límites reales",
    keyConceptBadge: "AUDITORÍA COMPARATIVA / ROL OPERATORIO",
    keyConceptTitle: "Capacidades complementarias, nunca en competencia directa.",
    keyConceptText: "La máquina calcula con exactitud matemática; el médico actúa con criterio clínico.",
    centerCardBadge: "TABLA DE EVALUACIÓN MULTIFACTORIAL",
    centerCardContentSvg: `
      <!-- Table Header -->
      <g transform="translate(10, 10)">
        <rect width="460" height="36" rx="8" fill="#0284c7"/>
        <text x="130" y="23" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">DOMINIO CLÍNICO</text>
        <text x="290" y="23" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">ALGORITMO IA</text>
        <text x="400" y="23" fill="#ffffff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">ANESTESIÓLOGO</text>
      </g>

      <!-- Row 1: Big data -->
      <g transform="translate(10, 55)">
        <rect width="460" height="48" rx="6" fill="#0f172a" stroke="#1e293b" stroke-width="1"/>
        <text x="15" y="30" fill="#bae6fd" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">Procesar miles de datos/seg</text>
        <text x="290" y="30" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">Excelente (10/10)</text>
        <text x="400" y="30" fill="#fbbf24" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">Fatiga cognitiva</text>
      </g>

      <!-- Row 2: Predicción hipotensión -->
      <g transform="translate(10, 110)">
        <rect width="460" height="48" rx="6" fill="#0f172a" stroke="#1e293b" stroke-width="1"/>
        <text x="15" y="30" fill="#bae6fd" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">Predicción HPI anticipada</text>
        <text x="290" y="30" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">Muy Alta (HPI)</text>
        <text x="400" y="30" fill="#38bdf8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">Interpreta causa</text>
      </g>

      <!-- Row 3: Destreza motora -->
      <g transform="translate(10, 165)">
        <rect width="460" height="48" rx="6" fill="#0f172a" stroke="#1e293b" stroke-width="1"/>
        <text x="15" y="30" fill="#bae6fd" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">Punción, intubación, catéteres</text>
        <text x="290" y="30" fill="#f87171" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">0% (Inútil)</text>
        <text x="400" y="30" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">100% Destreza</text>
      </g>

      <!-- Row 4: Vía aérea difícil -->
      <g transform="translate(10, 220)">
        <rect width="460" height="48" rx="6" fill="#0f172a" stroke="#1e293b" stroke-width="1"/>
        <text x="15" y="30" fill="#bae6fd" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">Crisis de vía aérea (FONA)</text>
        <text x="290" y="30" fill="#f87171" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">0% Capacidad</text>
        <text x="400" y="30" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">Rescate vital</text>
      </g>

      <!-- Row 5: Liderazgo en paro -->
      <g transform="translate(10, 275)">
        <rect width="460" height="48" rx="6" fill="#0f172a" stroke="#1e293b" stroke-width="1"/>
        <text x="15" y="30" fill="#bae6fd" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">Liderazgo en RCP / Crisis</text>
        <text x="290" y="30" fill="#fbbf24" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">Consejero pasivo</text>
        <text x="400" y="30" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">Líder de escena</text>
      </g>

      <!-- Row 6: Responsabilidad -->
      <g transform="translate(10, 330)">
        <rect width="460" height="48" rx="6" fill="#0f172a" stroke="#1e293b" stroke-width="1"/>
        <text x="15" y="30" fill="#bae6fd" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="700">Responsabilidad bioética/legal</text>
        <text x="290" y="30" fill="#f87171" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">Ninguna</text>
        <text x="400" y="30" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">Plena y personal</text>
      </g>
    `,
    points: [
      { emoji: "🧩", title: "SINERGIA DE FORTALEZAS", desc: "El algoritmo aporta velocidad y cómputo; el médico aporta criterio y resolución." },
      { emoji: "🛡️", title: "LA MÁQUINA COMO ESCUDO ANALÍTICO", desc: "Reduce el error humano por distracción y permite detectar eventos antes de que causen daño." },
      { emoji: "👑", title: "EL MÉDICO COMO COMANDANTE", desc: "El quirófano es un barco en tormenta; la IA es el radar y el anestesiólogo es el capitán." }
    ],
    footerCategory: "SÍNTESIS DE ROLES EN PABELLÓN",
    footerHighlight: "LA IA ES UN SENSOR PRODIGIOSO; EL MÉDICO ES EL CAPITÁN"
  },

  // Placa 8: Los algoritmos no son nuestros reemplazos
  {
    plateNumber: 8,
    fileName: "1794310939547_Placa_8_los_algoritmos_no_so_4x5.jpg",
    badgeText: "EL MODELO CENTAURO MÉDICO-DIGITAL",
    title: "EL COPILOTO MÁS BRILLANTE DE LA HISTORIA",
    subtitle: "Los algoritmos no vienen a sustituirnos: vienen a blindar nuestras decisiones",
    keyConceptBadge: "ANALOGÍA DE LA AVIACIÓN COMERCIAL",
    keyConceptTitle: "¿Subirías a un avión comercial tripulado solo por piloto automático?",
    keyConceptText: "El piloto automático vuela el 95% del viaje, pero dos pilotos expertos vigilan la cabina.",
    centerCardBadge: "CABINA QUIRÚRGICA HIPERCONECTADA",
    centerCardContentSvg: `
      <!-- Cockpit concept visualization -->
      <g transform="translate(15, 15)">
        <rect width="450" height="230" rx="16" fill="#030712" stroke="#0ea5e9" stroke-width="2"/>
        
        <!-- Pilot silhouette left -->
        <circle cx="120" cy="70" r="30" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
        <path d="M 80 140 C 80 105, 160 105, 160 140 Z" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
        <text x="120" y="165" fill="#38bdf8" font-family="'Liberation Sans', sans-serif" font-size="13" font-weight="900" text-anchor="middle">ANESTESIÓLOGO</text>
        <text x="120" y="185" fill="#bae6fd" font-family="'Liberation Sans', sans-serif" font-size="11" font-weight="700" text-anchor="middle">Comandante de Cabina</text>

        <!-- Center console -->
        <rect x="195" y="40" width="60" height="110" rx="8" fill="#1e293b" stroke="#10b981" stroke-width="1.5"/>
        <text x="225" y="80" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="16" font-weight="900" text-anchor="middle">⚡</text>
        <text x="225" y="105" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="9" font-weight="900" text-anchor="middle">CONSOLA</text>
        <text x="225" y="120" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="8" font-weight="700" text-anchor="middle">CENTAURO</text>

        <!-- Copilot AI right -->
        <circle cx="330" cy="70" r="30" fill="#1e293b" stroke="#a855f7" stroke-width="2"/>
        <rect x="315" y="55" width="30" height="30" rx="6" fill="#9333ea" opacity="0.4"/>
        <text x="330" y="75" fill="#f0abfc" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900" text-anchor="middle">IA</text>
        <path d="M 290 140 C 290 105, 370 105, 370 140 Z" fill="#0f172a" stroke="#a855f7" stroke-width="2"/>
        <text x="330" y="165" fill="#c084fc" font-family="'Liberation Sans', sans-serif" font-size="13" font-weight="900" text-anchor="middle">ALGORITMOS IA</text>
        <text x="330" y="185" fill="#e9d5ff" font-family="'Liberation Sans', sans-serif" font-size="11" font-weight="700" text-anchor="middle">Copiloto de Navegación</text>
      </g>

      <rect x="15" y="260" width="450" height="125" rx="14" fill="#0f172a" stroke="#334155" stroke-width="1.5"/>
      <text x="35" y="290" fill="#facc15" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900">EL BENEFICIO SUPREMO: SEGURIDAD DEL PACIENTE</text>
      <text x="35" y="318" fill="#e2e8f0" font-family="'Liberation Sans', sans-serif" font-size="12.5" font-weight="600">• El copiloto nunca duerme, no pestañea y no se fatiga tras 10 horas de guardia.</text>
      <text x="35" y="342" fill="#e2e8f0" font-family="'Liberation Sans', sans-serif" font-size="12.5" font-weight="600">• El anestesiólogo aporta la pericia, la destreza manual y la responsabilidad.</text>
      <text x="35" y="366" fill="#38bdf8" font-family="'Liberation Sans', sans-serif" font-size="12.5" font-weight="900">• Juntos conforman el equipo más seguro y confiable de la historia médica.</text>
    `,
    points: [
      { emoji: "✈️", title: "EL MODELO DE SEGURIDAD AERONÁUTICA", desc: "La automatización redujo la siniestralidad aérea; lo mismo ocurrirá en anestesia." },
      { emoji: "🧘", title: "LIBERACIÓN DE ESTRÉS INNECESARIO", desc: "Menos tensión memorizando cifras, más atención centrada en la evolución del paciente." },
      { emoji: "📈", title: "MENOR MORBIMORTALIDAD PERIOPERATORIA", desc: "Menos hipotensión no advertida, menor hipoxia oculta y mejor perfil de despertar." }
    ],
    footerCategory: "VISIÓN ESTRATÉGICA DE LA ESPECIALIDAD",
    footerHighlight: "EL HUMANO POTENCIADO POR IA ES INVENCIBLE"
  },

  // Placa 9: Veredicto final - Amenaza o evolución
  {
    plateNumber: 9,
    fileName: "1794310939548_Placa_9_amenaza_o_evolucion_4x5.jpg",
    badgeText: "VEREDICTO DEFINITIVO & EL FUTURO HOY",
    title: "¿AMENAZA O EVOLUCIÓN PROFESIONAL?",
    subtitle: "El Anestesiólogo del Futuro y la Conclusión de la Trinchera",
    keyConceptBadge: "VEREDICTO FINAL / CONCLUSIÓN CLÍNICA",
    keyConceptTitle: "La IA no va a reemplazar al anestesiólogo.",
    keyConceptText: "Pero el anestesiólogo que domine la IA reemplazará al que se niegue a aprenderla.",
    centerCardBadge: "LOS 3 MANDAMIENTOS PARA EL ESPECIALISTA MODERNO",
    centerCardContentSvg: `
      <!-- 3 Pillars future -->
      <g transform="translate(15, 10)">
        <rect width="450" height="95" rx="12" fill="#0f172a" stroke="#0ea5e9" stroke-width="2"/>
        <text x="25" y="35" fill="#38bdf8" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900">PILAR 1: DOMINA LA TECNOLOGÍA</text>
        <text x="25" y="60" fill="#e2e8f0" font-family="'Liberation Sans', sans-serif" font-size="12.5" font-weight="600">Aprende farmacocinética TCI, Closed-Loop, análisis de contorno</text>
        <text x="25" y="80" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="600">de pulso y EEG cerebral procesado. Sé tú quien mande al sistema.</text>
      </g>

      <g transform="translate(15, 115)">
        <rect width="450" height="95" rx="12" fill="#0f172a" stroke="#10b981" stroke-width="2"/>
        <text x="25" y="35" fill="#34d399" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900">PILAR 2: PERFECCIONA TUS HABILIDADES NO TÉCNICAS</text>
        <text x="25" y="60" fill="#e2e8f0" font-family="'Liberation Sans', sans-serif" font-size="12.5" font-weight="600">Comunica con claridad bajo estrés, entrena Crisis Resource Management</text>
        <text x="25" y="80" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="600">(CRM), liderazgo en quirófano y toma de decisiones éticas rápidas.</text>
      </g>

      <g transform="translate(15, 220)">
        <rect width="450" height="95" rx="12" fill="#0f172a" stroke="#f59e0b" stroke-width="2"/>
        <text x="25" y="35" fill="#fbbf24" font-family="'Liberation Sans', sans-serif" font-size="14" font-weight="900">PILAR 3: NUNCA PIERDAS EL TOQUE HUMANO</text>
        <text x="25" y="60" fill="#e2e8f0" font-family="'Liberation Sans', sans-serif" font-size="12.5" font-weight="600">El paciente que confía su vida en tus manos busca a un médico compasivo,</text>
        <text x="25" y="80" fill="#94a3b8" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="600">valiente y responsable. La medicina sigue siendo un arte entre personas.</text>
      </g>

      <g transform="translate(15, 330)">
        <rect width="450" height="65" rx="12" fill="#1e1b4b" stroke="#818cf8" stroke-width="1.5"/>
        <text x="225" y="28" fill="#e0e7ff" font-family="'Liberation Sans', sans-serif" font-size="12" font-weight="900" text-anchor="middle">DR. CARLOS LEAL • ANESTESIAPRO 2026</text>
        <text x="225" y="50" fill="#c7d2fe" font-family="'Liberation Sans', sans-serif" font-size="11.5" font-weight="700" text-anchor="middle">Comprometidos con la excelencia y educación continua en anestesiología</text>
      </g>
    `,
    points: [
      { emoji: "🚀", title: "ADOPCIÓN PROACTIVA, NO RESISTENCIA", desc: "El médico que abraza la innovación lidera el cambio y protege su valor profesional." },
      { emoji: "🩺", title: "EL QUIRÓFANO EXIGE PRESENCIA REAL", desc: "Ninguna pantalla ni procesador podrá sustituir tu criterio junto a la cabecera del enfermo." },
      { emoji: "📲", title: "COMPARTE CON TU EQUIPO QUIRÚRGICO", desc: "Difunde este carrusel con residentes y colegas para promover una práctica de vanguardia." }
    ],
    footerCategory: "CONCLUSIÓN DEFINITIVA DE LA GUÍA",
    footerHighlight: "EL FUTURO NO SE TEME: SE LIDERA Y SE PRACTICA"
  }
];

async function main() {
  console.log(`Starting generation of ${plates.length} plates (Placas 2-9)...`);

  const createdFilePaths = [];

  for (const plate of plates) {
    console.log(`\nRendering Placa ${plate.plateNumber}: ${plate.title}...`);
    const svgContent = renderPlateSvg(plate);
    
    // Save SVG temporarily
    const tmpSvg = path.join("/tmp", `plate_${plate.plateNumber}.svg`);
    const tmpPng = path.join("/tmp", `plate_${plate.plateNumber}.png`);
    const outJpg = path.join(uploadsDir, plate.fileName);

    fs.writeFileSync(tmpSvg, svgContent);

    // Render to PNG via Resvg
    const resvg = new Resvg(svgContent, {
      fitTo: { mode: "width", value: 1024 }
    });
    const pngBuffer = resvg.render().asPng();
    fs.writeFileSync(tmpPng, pngBuffer);

    // Convert PNG to JPG using ImageMagick convert with high quality 94
    execSync(`convert "${tmpPng}" -quality 94 "${outJpg}"`);

    // Mirror to dist/uploads if it exists
    if (fs.existsSync(distUploads)) {
      try {
        fs.copyFileSync(outJpg, path.join(distUploads, plate.fileName));
      } catch (e) {}
    }

    const stat = fs.statSync(outJpg);
    console.log(`✅ Generated ${plate.fileName} (${stat.size} bytes)`);
    createdFilePaths.push(`/uploads/${plate.fileName}`);
  }

  console.log("\nAll 8 plates generated successfully!");
  console.log("File paths:", createdFilePaths);
}

main().catch(err => {
  console.error("Error generating plates:", err);
  process.exit(1);
});
