import { AdvancedSimulationCase } from './clinicalCaseBank';

export const EDUCATION_CLINICAL_CASES: AdvancedSimulationCase[] = [
  {
    id: 'edu-case-spinal-hypotension',
    title: 'Hipotensión Severa y Bradicardia Progresiva Post-Raquídea en Cesárea',
    blindTitle: 'Colapso Hemodinámico y Bradicardia Progresiva tras Bloqueo Neuroaxial Obstétrico',
    category: 'Obstetricia',
    difficulty: 'Intermedio',
    patient: 'Femenina de 29 años, G2P1, 39 semanas de gestación, 78 kg, sin comorbilidades previas.',
    surgery: 'Cesárea segmentaria electiva bajo anestesia subaracnoidea (Bupivacaína hiperbárica 10 mg + Fentanilo 15 mcg).',
    timeInSurgery: 'Minuto 4 post-punción raquídea',
    initialVitals: {
      fc: 44,
      paSystolic: 64,
      paDiastolic: 36,
      paMean: 45,
      spo2: 93,
      etco2: 27,
      temp: 36.4,
      fr: 20,
      ecgRhythm: 'Bradicardia sinusal severa',
      ecgLead: 'DII'
    },
    ecgStripType: 'severe-brady',
    ecgFindingDescription: 'Bradicardia sinusal a 44 lpm con ondas P presentes y complejos QRS estrechos, secundaria a caída súbita de precarga (Reflejo de Bezold-Jarisch).',
    criticalContext: 'Cuatro minutos después de administrar la dosis intratecal y colocar a la paciente en decúbito dorsal, refiere náuseas intensas, bostezos, mareo y sensación de desvanecimiento. El monitor muestra descenso abrupto de PA de 122/74 a 64/36 mmHg y bradicardia progresiva a 44 lpm. Mantiene fonación normal y movilidad conservada de miembros superiores (nivel sensitivo T4).',
    questions: [
      {
        id: 'eq1',
        prompt: 'Considerando el nivel sensitivo en T4 y conservación de fuerza en miembros superiores, ¿cuál es la causa fisiopatológica primaria del cuadro actual?',
        options: [
          'Bloqueo espinal total con parálisis del centro respiratorio bulbar.',
          'Vasoplejía simpática sumada a compresión aortocava por el útero grávido y activación del reflejo de Bezold-Jarisch.',
          'Embolia de líquido amniótico masiva previa a la histerotomía.',
          'Reacción anafiláctica aguda a la bupivacaína hiperbárica.'
        ],
        correctIndex: 1,
        explanation: 'La simpatectomía neuroaxial reduce bruscamente las resistencias vasculares sistémicas y la precarga venosa, agravada por la compresión de la vena cava inferior en decúbito supino. El ventrículo derecho casi vacío desencadena mecanorreceptores vagales (Bezold-Jarisch) provocando bradicardia paradójica.',
        keyLearningPoint: 'La fonación conservada y fuerza intacta en brazos descartan bloqueo espinal alto/total, orientando a hipoperfusión por simpatectomía y compresión aortocava.'
      },
      {
        id: 'eq2',
        prompt: '¿Cuál es el conjunto de medidas farmacológicas y mecánicas de primera línea para rescatar de inmediato a la madre y proteger la perfusión placentaria?',
        options: [
          'Inducción de secuencia rápida e intubación orotraqueal inmediata.',
          'Desplazamiento uterino a la izquierda (15°), oxígeno suplementario, bolo rápido de cristaloides y vasopresor alfa/beta adrenérgico (Efedrina o Fenilefrina + Atropina).',
          'Administrar Furosemida 20 mg IV para reducir la congestión venosa.',
          'Colocar a la paciente en posición de Trendelenburg pronunciada de 30° sin vasopresores.'
        ],
        correctIndex: 1,
        explanation: 'El desplazamiento uterino izquierdo libera la compresión de la vena cava inferior restaurando el retorno venoso de inmediato. Ante hipotensión CON bradicardia severa (FC 44 lpm), la combinación de Efedrina (5–10 mg IV) o Fenilefrina asociada a Atropina (0.5 mg IV) y co-carga de cristaloides restablece la PAM y el gasto cardíaco maternofetal.',
        keyLearningPoint: 'En obstetricia, si hay hipotensión con taquicardia se prefiere Fenilefrina (50–100 mcg IV); si coexiste bradicardia marcada (< 50 lpm), la Efedrina y la Atropina evitan mayor bradicardia refleja.'
      },
      {
        id: 'eq3',
        prompt: 'Si tras 10 mg de Efedrina y 0.5 mg de Atropina la bradicardia empeorara a 32 lpm y la paciente perdiera el estado de alerta sin pulso palpable, ¿cuál es la conducta inmediata?',
        options: [
          'Esperar 3 minutos a que haga efecto la segunda dosis de Efedrina.',
          'Iniciar RCP de alta calidad con desplazamiento uterino manual a la izquierda, Adrenalina 1 mg IV y preparar histerotomía de reanimación si no hay RCE a los 4 minutos.',
          'Administrar Sulfato de Magnesio 4 g IV en bolo.',
          'Colocar exclusivamente mascarilla facial sin compresiones torácicas por el embarazo.'
        ],
        correctIndex: 1,
        explanation: 'Ante paro cardiorrespiratorio en gestante mayor de 20 semanas, las compresiones torácicas requieren desplazamiento uterino manual izquierdo continuo, Adrenalina según ACLS y activación de cesárea perimortem a los 4–5 minutos si no hay retorno a la circulación espontánea.',
        keyLearningPoint: 'Las náuseas y bostezos tras una raquídea son signos tempranos de hipoperfusión del tronco cerebral; tratarlos agresivamente evita la progresión al paro.'
      },
      {
        id: 'eq4',
        prompt: '¿Qué estrategia preventiva basada en guías internacionales reduce significativamente la incidencia de esta complicación en futuras cesáreas?',
        options: [
          'Prehidratar únicamente con 2 litros de dextrosa al 5% antes de entrar a quirófano.',
          'Infusión profiláctica continua de Fenilefrina (o Norepinefrina diluida) iniciada inmediatamente tras la inyección intratecal + co-carga de cristaloides + cuña izquierda.',
          'Subir la dosis de bupivacaína hiperbárica a 18 mg para acortar la cirugía.',
          'Administrar Nitroglicerina profiláctica antes del bloqueo.'
        ],
        correctIndex: 1,
        explanation: 'El consenso internacional de anestesia obstétrica recomienda iniciar una infusión profiláctica titulable de Fenilefrina (25–50 mcg/min) o Norepinefrina inmediatamente tras la punción subaracnoidea junto con co-carga rápida de cristaloides y desplazamiento uterino izquierdo.',
        keyLearningPoint: 'La profilaxis con infusión vasopresora supera ampliamente el tratamiento reactivo en bolos para preservar el pH de la arteria umbilical.'
      }
    ],
    debriefing: {
      takeawaySummary: 'La hipotensión post-raquídea en la gestante ocurre hasta en el 70% de las cesáreas si no se realiza profilaxis. El manejo oportuno combina liberación mecánica de la vena cava inferior, co-carga hídrica y elección racional del vasopresor según la frecuencia cardíaca (Fenilefrina si taquicárdica; Efedrina/Atropina si bradicárdica).',
      guidelineReference: 'Consenso Internacional SOAP / AAGBI sobre Manejo de Hipotensión en Cesárea bajo Anestesia Espinal.',
      authorPearls: 'Nunca subestimes unas náuseas súbitas en los primeros 5 minutos tras la raquídea: casi siempre preceden al desplome de la presión arterial en el monitor.'
    }
  },
  {
    id: 'edu-case-malignant-hyperthermia',
    title: 'Hipertermia Maligna Fulminante por Sevoflurano y Succinilcolina',
    blindTitle: 'Hipercapnia Inexplicable, Rigidez Muscular y Taquicardia Extrema en Inducción',
    category: 'Cardiovascular / Crisis',
    difficulty: 'Experto',
    patient: 'Masculino de 19 años, 72 kg, deportista sano, antecedente familiar desconocido de complicación anestésica.',
    surgery: 'Reducción abierta de fractura de antebrazo bajo anestesia general balanceada.',
    timeInSurgery: 'Minuto 18 de mantenimiento con Sevoflurano 2.2%',
    initialVitals: {
      fc: 148,
      paSystolic: 158,
      paDiastolic: 96,
      paMean: 117,
      spo2: 91,
      etco2: 82,
      temp: 39.6,
      fr: 18,
      ecgRhythm: 'Taquicardia sinusal con ondas T picudas',
      ecgLead: 'DII'
    },
    ecgStripType: 'sinus-tach',
    ecgFindingDescription: 'Taquicardia sinusal severa a 148 lpm con ondas T altas y picudas (sospecha de hiperkalemia aguda) y extrasístoles ventriculares frecuentes.',
    criticalContext: 'Tras inducción con Fentanilo, Propofol y Succinilcolina 100 mg se evidenció dificultad transitoria para abrir la boca (espasmo de maseteros). A los 18 minutos bajo Sevoflurano, el EtCO2 asciende rápidamente de 36 a 82 mmHg sin respuesta al aumento del volumen minuto; el absorbente de cal sodada está muy caliente y violáceo, la temperatura esofágica sube a 39.6 °C y aparece rigidez muscular generalizada.',
    questions: [
      {
        id: 'mh1',
        prompt: '¿Cuál es el diagnóstico clínico prioritario ante espasmo de maseteros previo, aumento incoercible del EtCO2, cal sodada sobrecalentada e hipertermia?',
        options: [
          'Plano anestésico superficial por dolor quirúrgico agudo.',
          'Crisis aguda de Hipertermia Maligna (estado hipermetabólico fulminante del músculo esquelético).',
          'Fallo de válvulas unidireccionales de la máquina de anestesia solamente.',
          'Sepsis bacteriana de inicio súbito intraoperatorio.'
        ],
        correctIndex: 1,
        explanation: 'El incremento rápido e inexplicable de EtCO2 (a menudo el signo más precoz y sensible) junto con rigidez de maseteros/generalizada, taquicardia e hipertermia bajo anestésicos volátiles y/o succinilcolina define una crisis de Hipertermia Maligna por mutación del receptor RYR1.',
        keyLearningPoint: 'La hipercapnia refractaria al aumento de ventilación minuto suele aparecer minutos antes que la elevación térmica en el termómetro central.'
      },
      {
        id: 'mh2',
        prompt: '¿Cuáles son las acciones INMEDIATAS y simultáneas de rescate que detienen la cascada hipermetabólica?',
        options: [
          'Aumentar Sevoflurano al 5% para profundizar el plano anestésico y bajar la taquicardia.',
          'Pedir ayuda, cerrar vaporizador de Sevoflurano inmediatamente, ventilar con O2 al 100% a alto flujo (>10 L/min), colocar filtros de carbón activado (o cambiar circuito) y administrar Dantroleno Sódico 2.5 mg/kg IV.',
          'Administrar Neostigmina para revertir la rigidez de maseteros.',
          'Bajar solo la frecuencia respiratoria para conservar el CO2.'
        ],
        correctIndex: 1,
        explanation: 'El único antídoto específico es el Dantroleno sódico (bolo inicial 2.5 mg/kg IV rápido, repetible cada 5 min hasta controlar signos, pudiendo superar 10 mg/kg) junto con la suspensión inmediata de agentes gatillo (halogenados) y cambio a TIVA.',
        keyLearningPoint: 'No esperes a confirmar con CPK ni gases arteriales: ante la sospecha clínica de Hipertermia Maligna se cierra el halogenado y se prepara Dantroleno de inmediato.'
      },
      {
        id: 'mh3',
        prompt: 'La gasometría muestra pH 7.09, K+ 7.1 mEq/L y ondas T picudas con ensanchamiento del QRS. ¿Qué fármaco está FORMALMENTE CONTRAINDICADO en esta crisis por causar hiperkalemia mortal y colapso cardíaco junto al Dantroleno?',
        options: [
          'Gluconato de calcio al 10% IV para estabilizar la membrana miocárdica.',
          'Verapamilo o Diltiazem (bloqueadores de canales de calcio).',
          'Bicarbonato de sodio e Insulina regular con Dextrosa.',
          'Salbutamol nebulizado.'
        ],
        correctIndex: 1,
        explanation: 'La combinación de bloqueadores de canales de calcio (Verapamilo, Diltiazem) con Dantroleno produce depresión miocárdica severa, bloqueo AV completo e hiperkalemia potencialmente letal.',
        keyLearningPoint: 'Para tratar arritmias en Hipertermia Maligna nunca uses calcioantagonistas; corrige acidosis e hiperkalemia (Calcio IV, Insulina+Dextrosa, Bicarbonato) y usa Amiodarona si persisten arritmias.'
      },
      {
        id: 'mh4',
        prompt: 'Una vez estabilizados EtCO2 y temperatura (< 38 °C), ¿cuál es el manejo correcto post-crisis?',
        options: [
          'Extubar inmediatamente en sala y enviar a domicilio en 4 horas.',
          'Trasladar a UCI con monitorización continua al menos 48–72 horas, manteniendo Dantroleno 1 mg/kg IV cada 4–6 horas (por riesgo de recrudescencia del 20–25%), hidratación agresiva y vigilancia de rabdomiólisis.',
          'Reiniciar Sevoflurano a dosis bajas para cerrar la piel.',
          'Suspender líquidos IV para evitar edema.'
        ],
        correctIndex: 1,
        explanation: 'Hasta un 20–25% de los pacientes presentan rebote o recrudescencia de la crisis en las primeras 24–48 horas, además de riesgo de mioglobinuria y lesión renal aguda, por lo que requieren UCI, diuresis forzada (>1–2 mL/kg/h) y Dantroleno de mantenimiento.',
        keyLearningPoint: 'La recrudescencia tras una Hipertermia Maligna controlada exige vigilancia mínima de 48 horas en UCI y mantenimiento con Dantroleno.'
      }
    ],
    debriefing: {
      takeawaySummary: 'La Hipertermia Maligna es una emergencia farmacogenética de mortalidad superior al 80% sin tratamiento, reducida a < 5% cuando se suspende el gatillo, se administra Dantroleno precozmente (2.5 mg/kg IV) y se trata activamente la hiperkalemia, acidosis y rabdomiólisis.',
      guidelineReference: 'Guías MHAUS (Malignant Hyperthermia Association of the US) y EMHG.',
      authorPearls: 'Cuando el EtCO2 suba de manera inexplicable y la cal sodada queme al tacto, no ajustes primero la ventilación pensando en error del sensor: descarta Hipertermia Maligna antes de que sea tarde.'
    }
  },
  {
    id: 'edu-case-last-toxicity',
    title: 'Toxicidad Sistémica por Anestésicos Locales (LAST) Post-Bloqueo Supraclavicular',
    blindTitle: 'Convulsiones Tónico-Clónicas y Colapso Cardiovascular tras Bloqueo Regional',
    category: 'Cardiovascular / Crisis',
    difficulty: 'Experto',
    patient: 'Femenina de 62 años, 60 kg, fractura de húmero proximal, antecedente de cardiopatía hipertensiva.',
    surgery: 'Osteosíntesis de húmero bajo bloqueo supraclavicular con Bupivacaína 0.5% (30 mL = 150 mg).',
    timeInSurgery: 'Minuto 2 tras finalizar la inyección del bloqueo',
    initialVitals: {
      fc: 162,
      paSystolic: 66,
      paDiastolic: 38,
      paMean: 47,
      spo2: 84,
      etco2: 21,
      temp: 36.2,
      fr: 8,
      ecgRhythm: 'Taquicardia ventricular polimorfa / QRS ancho',
      ecgLead: 'DII'
    },
    ecgStripType: 'ventricular-tach',
    ecgFindingDescription: 'Complejos QRS muy anchos y rápidos (162 lpm) alternando hacia taquicardia ventricular polimorfa por bloqueo de canales de sodio cardíacos.',
    criticalContext: 'Dos minutos después de completar el bloqueo de plexo braquial, la paciente refiere sabor metálico en la boca, acúfenos (tinnitus) y agitación intensa; segundos después presenta convulsiones tónico-clónicas generalizadas seguidas de pérdida de conciencia, hipoventilación (SpO2 84%) e hipotensión severa con QRS ancho en el trazado electrocardiográfico.',
    questions: [
      {
        id: 'last1',
        prompt: '¿Qué evento crítico acaba de producirse y por qué la Bupivacaína representa el mayor riesgo de colapso refractario?',
        options: [
          'Crisis hipertensiva por miedo al procedimiento.',
          'Toxicidad Sistémica por Anestésicos Locales (LAST) por absorción o inyección intravascular inadvertida, con alta afinidad y lenta disociación de la bupivacaína sobre canales Na+ miocárdicos.',
          'Neumotórax tardío a las 2 horas sin compromiso cardíaco.',
          'Accidente cerebrovascular hemorrágico espontáneo.'
        ],
        correctIndex: 1,
        explanation: 'Los síntomas neurológicos iniciales (sabor metálico, tinnitus, convulsiones) seguidos rápidamente de arritmias ventriculares e hipotensión son clásicos de LAST. La Bupivacaína posee altísima liposolubilidad y unión prolongada a canales de Na+ cardíacos ("fast-in, slow-out").',
        keyLearningPoint: 'La hipoxia y la acidosis generadas durante las convulsiones potencian exponencialmente la cardiotoxicidad de los anestésicos locales.'
      },
      {
        id: 'last2',
        prompt: 'Además de asegurar la vía aérea y oxigenar al 100%, ¿cuál es el fármaco de elección para detener las convulsiones evitando empeorar el colapso hemodinámico?',
        options: [
          'Propofol en bolo alto de 200 mg IV.',
          'Benzodiacepina intravenosa (Midazolam 2–5 mg IV o Diazepam/Lorazepam), evitando dosis altas de Propofol ante inestabilidad cardiovascular.',
          'Lidocaína 100 mg IV para estabilizar la membrana neuronal.',
          'Fenitoína en bolo rápido IV.'
        ],
        correctIndex: 1,
        explanation: 'Las benzodiacepinas suprimen las convulsiones sin causar depresión miocárdica severa. Dosis altas de Propofol están contraindicadas cuando existe compromiso hemodinámico en LAST, y la Lidocaína está prohibida porque suma toxicidad de anestésico local.',
        keyLearningPoint: 'Nunca uses Lidocaína para tratar arritmias ni convulsiones en una intoxicación por otro anestésico local.'
      },
      {
        id: 'last3',
        prompt: '¿Cuál es el esquema posológico inicial oficial de la Emulsión Lipídica al 20% (ASRA) en esta paciente de 60 kg?',
        options: [
          'Bolo único de 10 mL totales de lípidos y suspender.',
          'Bolo IV de 1.5 mL/kg (90 mL en 2–3 min) seguido de infusión continua de 0.25 mL/kg/min (15 mL/min), pudiendo repetir el bolo si persiste inestabilidad.',
          'Administrar exclusivamente Solución Salina al 0.9%.',
          'Emulsión lipídica por vía intramuscular.'
        ],
        correctIndex: 1,
        explanation: 'El protocolo ASRA (para pacientes < 70 kg usa peso real, >= 70 kg dosis estándar ~100 mL en bolo) indica bolo inicial de 1.5 mL/kg de Emulsión Lipídica al 20% seguido de infusión de 0.25 mL/kg/min. Los lípidos actúan como "sumidero lipídico" (lipid sink) y restauran la bioenergética mitocondrial miocárdica.',
        keyLearningPoint: 'La emulsión lipídica al 20% debe mantenerse al menos 10–15 minutos después de lograr la estabilidad hemodinámica (dosis máxima recomendada ~12 mL/kg).'
      },
      {
        id: 'last4',
        prompt: 'Si la paciente progresa a paro cardíaco por LAST, ¿qué modificación CRUCIAL aplica a la dosis estándar de Adrenalina del ACLS?',
        options: [
          'Duplicar la adrenalina a 2 mg cada 2 minutos.',
          'Reducir la adrenalina a bolos pequeños iniciales (< 1 mcg/kg, ej. 50–100 mcg IV) y EVITAR Vasopresina, bloqueadores de calcio y beta-bloqueantes.',
          'Administrar Vasopresina 40 UI obligatoria.',
          'Suspender las compresiones torácicas después de 5 minutos.'
        ],
        correctIndex: 1,
        explanation: 'Dosis estándar de 1 mg de Adrenalina o Vasopresina empeoran la poscarga, la acidosis y precipitan edema pulmonar y falla de la terapia lipídica en LAST. ASRA recomienda microdosis de Adrenalina (< 1 mcg/kg) y reanimación prolongada considerando ECMO/circulación extracorpórea.',
        keyLearningPoint: 'En paro por LAST: microdosis de adrenalina (< 1 mcg/kg), cero lidocaína, cero vasopresina y emulsión lipídica precoz.'
      }
    ],
    debriefing: {
      takeawaySummary: 'La Toxicidad Sistémica por Anestésicos Locales (LAST) exige reconocimiento inmediato ante síntomas neurológicos o disritmias tras bloqueos regionales. El manejo pivote es: vía aérea/O2 100%, benzodiacepina para convulsiones, Emulsión Lipídica 20% (1.5 mL/kg + infusión) y modificación del ACLS evitando altas dosis de adrenalina y lidocaína.',
      guidelineReference: 'Checklist Oficial ASRA (American Society of Regional Anesthesia and Pain Medicine) para LAST.',
      authorPearls: 'Ten siempre una bolsa de Emulsión Lipídica al 20% identificada en la sala donde realices bloqueos de alto volumen; los minutos que ahorras buscándola salvan el miocardio.'
    }
  },
  {
    id: 'edu-case-ped-bronchospasm',
    title: 'Broncoespasmo Severo Intraoperatorio y "Tórax Silencioso" en Pediatría',
    blindTitle: 'Presión Pico Extrema (46 cmH2O), Capnografía en Aleta de Tiburón y Desaturación',
    category: 'Pediatría',
    difficulty: 'Avanzado',
    patient: 'Escolar masculino de 7 años, 24 kg, antecedente de asma alérgica e infección respiratoria alta hace 12 días.',
    surgery: 'Apendicectomía laparoscópica de urgencia bajo anestesia general con intubación orotraqueal.',
    timeInSurgery: 'Minuto 2 tras la intubación y conexión al ventilador',
    initialVitals: {
      fc: 146,
      paSystolic: 94,
      paDiastolic: 56,
      paMean: 69,
      spo2: 83,
      etco2: 58,
      temp: 36.8,
      fr: 22,
      ecgRhythm: 'Taquicardia sinusal por hipoxemia/hipercapnia',
      ecgLead: 'DII'
    },
    ecgStripType: 'sinus-tach',
    ecgFindingDescription: 'Taquicardia sinusal a 146 lpm secundaria a hipercapnia aguda e hipoxemia; trazado capnográfico con marcada pendiente ascendente en aleta de tiburón.',
    criticalContext: 'Inmediatamente tras la intubación bajo plano superficial y sin aspiración previa, la presión pico de la vía aérea se dispara a 46 cmH2O, el volumen corriente espirado cae a menos de 60 mL, la SpO2 desciende al 83% y la onda de capnografía adopta un patrón pronunciado en "aleta de tiburón". A la auscultación casi no se percibe murmullo vesicular ("tórax silencioso").',
    questions: [
      {
        id: 'pb1',
        prompt: 'Además de pasar a ventilación manual con O2 al 100% para percibir la distensibilidad y descartar acodamiento/obstrucción mecánica del tubo, ¿cuál es la primera intervención farmacológica sobre la vía aérea?',
        options: [
          'Administrar Neostigmina para mejorar el tono bronquial.',
          'Profundizar el plano anestésico inmediatamente (incrementar Sevoflurano, Propofol 1–2 mg/kg o Ketamina 1 mg/kg IV) y administrar Salbutamol inhalado (6–10 puffs en rama inspiratoria).',
          'Extubar inmediatamente al niño en apnea.',
          'Aplicar PEEP de 16 cmH2O para abrir el bronquio.'
        ],
        correctIndex: 1,
        explanation: 'El broncoespasmo reflejo desencadenado por el tubo endotraqueal responde a la profundización anestésica (los halogenados y la Ketamina son potentes broncodilatadores) más agonistas beta-2 inhalados administrados directamente en el circuito.',
        keyLearningPoint: 'Ante presión pico súbita, SIEMPRE pasa a bolsa manual y descarta primero causas mecánicas (DOPE: Desplazamiento, Obstrucción por moco/sangre, Neumotórax, Equipo).'
      },
      {
        id: 'pb2',
        prompt: 'El paciente persiste con SpO2 81% y presiones inspiratorias críticas a pesar de Sevoflurano y Salbutamol. ¿Qué fármacos de rescate sistémico son indicados en broncoespasmo refractario?',
        options: [
          'Atracurio en bolo rápido IV.',
          'Adrenalina IV titulada (microbolos 1–2 mcg/kg o infusión), Sulfato de Magnesio IV (40–50 mg/kg en 15–20 min) e Hidrocortisona IV (2–4 mg/kg).',
          'Morfina en dosis altas por vía IV.',
          'Propranolol IV para reducir la taquicardia.'
        ],
        correctIndex: 1,
        explanation: 'En broncoespasmo severo que amenaza la vida ("tórax silencioso"), la Adrenalina IV titulada (1–2 mcg/kg) revierte la broncoconstricción rápidamente; el Sulfato de Magnesio relaja el músculo liso bronquial y el corticoide IV atenúa la inflamación tardía. Atracurio y Morfina liberan histamina empeorando el cuadro.',
        keyLearningPoint: 'Evita fármacos liberadores de histamina (Atracurio, Mivacurio, Morfina) y nunca des beta-bloqueadores no selectivos en crisis asmática intraoperatoria.'
      },
      {
        id: 'pb3',
        prompt: 'Al programar el ventilador mecánico durante la recuperación del broncoespasmo, ¿qué estrategia ventilatoria evita el barotrauma y el atrapamiento aéreo (auto-PEEP)?',
        options: [
          'Aumentar la frecuencia respiratoria a 35 rpm con relación I:E 1:1.',
          'Disminuir la frecuencia respiratoria y prolongar el tiempo espiratorio (relación I:E de 1:3 o 1:4), tolerando hipercapnia permisiva moderada.',
          'Ventilar con volumen corriente de 14 mL/kg.',
          'Cerrar por completo la válvula espiratoria.'
        ],
        correctIndex: 1,
        explanation: 'La obstrucción espiratoria requiere mayor tiempo para vaciar los alvéolos. Frecuencias respiratorias bajas y relación I:E larga (1:3 a 1:4) permiten el vaciado pulmonar completo y previenen hipotensión por auto-PEEP.',
        keyLearningPoint: 'En estatus asmático ventilado, la prioridad es prolongar la espiración para evitar atrapamiento aéreo y colapso hemodinámico.'
      },
      {
        id: 'pb4',
        prompt: 'Si al finalizar la cirugía el niño presenta respiración estable y buena mecánica, ¿cuál es una estrategia segura respecto al momento de la extubación en un paciente con hiperreactividad bronquial?',
        options: [
          'Despertar completamente con succión vigorosa repetida de la carina mientras tose sobre el tubo.',
          'Considerar extubación en plano profundo (si no hay vía aérea difícil ni estómago lleno) o administración de Lidocaína IV (1.5 mg/kg) / Dexmedetomidina para atenuar el reflejo tusígeno al despertar.',
          'Dejar bloqueado al paciente sin reversión al pasar a recuperación.',
          'Retirar el tubo mientras está en broncoespasmo activo.'
        ],
        correctIndex: 1,
        explanation: 'La estimulación mecánica del tubo endotraqueal durante el plano superficial del despertar es un potente desencadenante de nuevo broncoespasmo y laringoespasmo. Atenuar reflejos con Lidocaína IV o Dexmedetomidina, o extubar en plano profundo cuando sea seguro, reduce recurrencias.',
        keyLearningPoint: 'La vía aérea pediátrica hiperreactiva tras infección respiratoria reciente requiere inducción y emersión suaves para evitar crisis de reactividad.'
      }
    ],
    debriefing: {
      takeawaySummary: 'El broncoespasmo intraoperatorio pediátrico se manifiesta por presión pico elevada, capnografía en aleta de tiburón y disminución del murmullo vesicular. Requiere descartar obstrucción mecánica (DOPE), profundizar anestesia con halogenados/Ketamina, Salbutamol en circuito, rescate con Adrenalina IV titulada y Magnesio IV, más ventilación con tiempo espiratorio prolongado.',
      guidelineReference: 'Guías ESPA / SPA de Manejo de Crisis Respiratorias en Anestesia Pediátrica.',
      authorPearls: 'Cuando la presión pico sube de golpe en un niño, desconecta un segundo o ventila con la bolsa manual: tu mano distingue en 2 segundos si el tubo está mordido/tapado o si es broncoespasmo real.'
    }
  },
  {
    id: 'edu-case-intraop-ischemia',
    title: 'Isquemia Miocárdica Aguda Intraoperatoria e Infradesnivel ST',
    blindTitle: 'Depresión Progresiva del Segmento ST y Taquicardia en Paciente Coronario',
    category: 'Cardiovascular / Crisis',
    difficulty: 'Avanzado',
    patient: 'Masculino de 68 años, 84 kg, hipertenso, diabético tipo 2 y cardiopatía isquémica estable previa.',
    surgery: 'Colectomía derecha por neoplasia de colon (duración actual 95 min, sangrado estimado 650 mL).',
    timeInSurgery: 'Minuto 95 de mantenimiento quirúrgico',
    initialVitals: {
      fc: 118,
      paSystolic: 88,
      paDiastolic: 52,
      paMean: 64,
      spo2: 95,
      etco2: 33,
      temp: 35.7,
      fr: 14,
      ecgRhythm: 'Taquicardia sinusal con infradesnivel ST > 2 mm en V5/DII',
      ecgLead: 'DII / V5'
    },
    ecgStripType: 'st-elevation',
    ecgFindingDescription: 'Taquicardia sinusal a 118 lpm acompañada de marcada alteración del segmento ST (> 2 mm) que refleja desequilibrio agudo entre oferta y demanda de O2 miocárdico.',
    criticalContext: 'Tras un episodio de sangrado venoso moderado no compensado, la frecuencia cardíaca asciende a 118 lpm, la PA cae a 88/52 mmHg (PAM 64 mmHg) y el monitor de tendencia muestra desviación progresiva del segmento ST de -2.4 mm. La hemoglobina rápida de control reporta 7.8 g/dL.',
    questions: [
      {
        id: 'mi1',
        prompt: 'Desde el punto de vista fisiopatológico, ¿por qué la combinación de taquicardia (118 lpm) e hipotensión diastólica (52 mmHg) precipita isquemia subendocárdica aguda?',
        options: [
          'Porque aumenta demasiado el tiempo de diástole ventricular.',
          'Porque acorta drásticamente la diástole (cuando ocurre la perfusión coronaria izquierda), reduce la presión de perfusión coronaria (PAD - PTDVI) y eleva el consumo miocárdico de oxígeno.',
          'Porque el subendocardio recibe su irrigación exclusivamente en sístole.',
          'Porque disminuye la viscosidad sanguínea.'
        ],
        correctIndex: 1,
        explanation: 'El ventrículo izquierdo se perfunde principalmente durante la diástole. Al aumentar la frecuencia cardíaca > 100 lpm se recorta el tiempo diastólico mientras aumenta la demanda de O2; simultáneamente, una PAD baja (52 mmHg) desploma la presión de perfusión coronaria.',
        keyLearningPoint: 'La tríada taquicardia + hipotensión + anemia es el detonante clásico de isquemia miocárdica tipo 2 (MINS) en quirófano.'
      },
      {
        id: 'mi2',
        prompt: '¿Qué secuencia inmediata de medidas corrige simultáneamente la oferta y la demanda de O2 miocárdico en este escenario?',
        options: [
          'Administrar Nitroglicerina en bolo IV rápido para bajar aún más la PA a 70/40 mmHg.',
          'Restaurar la PAM/PAD con vasopresor suave (Fenilefrina/Norepinefrina) y volumen, corregir la anemia (transfundir concentrado globular por Hb 7.8 g/dL en cardiópata isquémico) y frenar la taquicardia una vez estabilizada la volemia (Esmolol titulable).',
          'Administrar Dopamina a dosis altas para llevar la FC a 150 lpm.',
          'Disminuir la FiO2 al 21%.'
        ],
        correctIndex: 1,
        explanation: 'Primero se corrige la presión de perfusión coronaria (restaurando volemia y PAD >= 65–70 mmHg) y la capacidad transportadora de oxígeno (umbral transfusional más liberal de 8–9 g/dL en isquemia activa). Nunca uses Nitroglicerina mientras esté hipotenso; controla la FC idealmente < 75–80 lpm con un betabloqueante ultracorto como Esmolol tras asegurar volemia.',
        keyLearningPoint: 'Jamás administres Nitroglicerina IV a un paciente coronario hipotenso; primero restablece la presión de perfusión coronaria.'
      },
      {
        id: 'mi3',
        prompt: 'Si tras normalizar PA (120/75 mmHg) y hemoglobina persistiera el desnivel del ST, ¿qué fármaco antiisquémico coronario titulable está indicado junto a la optimización analgésica?',
        options: [
          'Ketamina en dosis altas para estimular tono simpático.',
          'Infusión continua titulable de Nitroglicerina IV (si PAS > 100–110 mmHg) y analgesia opioide adecuada para suprimir descarga adrenérgica.',
          'Atropina 1 mg IV.',
          'Cloruro de potasio en bolo rápido.'
        ],
        correctIndex: 1,
        explanation: 'Con presión arterial adecuada, la Nitroglicerina IV dilata las arterias epicárdicas y reduce la tensión parietal telediastólica del VI, mejorando la perfusión subendocárdica.',
        keyLearningPoint: 'El control del dolor quirúrgico y la normotermia evitan picos de catecolaminas que disparan el consumo miocárdico de O2.'
      },
      {
        id: 'mi4',
        prompt: 'Al concluir la intervención, ¿qué conducta postoperatoria es indispensable ante un evento isquémico intraoperatorio documentado?',
        options: [
          'Dar de alta ambulatoria sin estudios adicionales si el paciente despierta sin dolor.',
          'Realizar ECG completo de 12 derivaciones, seriación de Troponina de alta sensibilidad (descartar IAM / MINS), vigilancia en UCI/UCIC y valoración temprana por Cardiología.',
          'Prohibir todo analgésico postoperatorio.',
          'Administrar Succinilcolina profiláctica en recuperación.'
        ],
        correctIndex: 1,
        explanation: 'Hasta el 65% de los infartos perioperatorios cursan sin dolor torácico típico por efecto residual analgésico y anestésico; el diagnóstico depende de ECG de 12 derivaciones y troponinas seriadas en vigilancia intensiva.',
        keyLearningPoint: 'La lesión miocárdica en cirugía no cardíaca (MINS) suele ser silente clínicamente; su detección con ECG y troponina reduce drásticamente la mortalidad a 30 días.'
      }
    ],
    debriefing: {
      takeawaySummary: 'Ante cambios del segmento ST en quirófano, la meta inmediata es equilibrar oferta y demanda miocárdica: asegurar oxigenación y hemoglobina adecuada, normalizar la presión diastólica/PAM, controlar el dolor y titular la frecuencia cardíaca sin provocar hipotensión.',
      guidelineReference: 'Guías ESC / AHA-ACC sobre Evaluación y Manejo Cardiovascular Perioperatorio en Cirugía No Cardíaca.',
      authorPearls: 'En un paciente coronario, cuidar la presión diastólica y evitar la taquicardia vale más que cualquier fármaco milagroso.'
    }
  },
  {
    id: 'edu-case-neuro-cushing',
    title: 'Hipertensión Endocraneana Aguda y Reflejo de Cushing en Craneotomía',
    blindTitle: 'Bradicardia Súbita, Hipertensión Severa y Edema Cerebral Intraoperatorio',
    category: 'Neuroanestesia',
    difficulty: 'Experto',
    patient: 'Masculino de 45 años, 76 kg, tumor frontal con edema perilesional en apertura dural.',
    surgery: 'Craneotomía frontal de resección tumoral bajo anestesia general.',
    timeInSurgery: 'Momento de apertura de duramadre (minuto 45)',
    initialVitals: {
      fc: 43,
      paSystolic: 196,
      paDiastolic: 108,
      paMean: 137,
      spo2: 97,
      etco2: 41,
      temp: 36.4,
      fr: 12,
      ecgRhythm: 'Bradicardia sinusal refleja severa',
      ecgLead: 'DII'
    },
    ecgStripType: 'severe-brady',
    ecgFindingDescription: 'Bradicardia sinusal marcada a 43 lpm coexistiendo con hipertensión arterial severa (196/108 mmHg), patrón hemodinámico clásico de respuesta de Cushing.',
    criticalContext: 'Durante la apertura de la duramadre, el neurocirujano alerta que el cerebro protruye tenso y sin latido a través de la craniectomía ("cerebro apretado"). En el monitor se observa ascenso súbito de la PA a 196/108 mmHg acompañado de bradicardia refleja a 43 lpm. El circuito marca Sevoflurano 2.3% y EtCO2 41 mmHg.',
    questions: [
      {
        id: 'nc1',
        prompt: '¿Qué representa hemodinámicamente la asociación de hipertensión arterial severa con bradicardia progresiva en este contexto neuroquirúrgico?',
        options: [
          'Dolor leve por incisión cutánea.',
          'Reflejo de Cushing secundario a hipertensión endocraneana aguda e isquemia del tronco encefálico intentando mantener la presión de perfusión cerebral.',
          'Bloqueo neuromuscular excesivo por rocuronio.',
          'Hipotermia inadvertida.'
        ],
        correctIndex: 1,
        explanation: 'Cuando la presión intracraneal (PIC) amenaza la perfusión cerebral (PPC = PAM - PIC), el centro vasomotor responde elevando la PAM de forma refleja, lo que activa barorreceptores carotídeos provocando bradicardia vagal (Tríada de Cushing).',
        keyLearningPoint: 'NUNCA trates agresivamente la hipertensión del reflejo de Cushing con vasodilatadores ni la bradicardia con atropina aislada sin bajar primero la presión intracraneal.'
      },
      {
        id: 'nc2',
        prompt: '¿Qué combinación de medidas inmediatas reduce el volumen intracraneal y relaja el parénquima cerebral de forma segura?',
        options: [
          'Bajar la cabecera de la mesa (Trendelenburg) y aumentar Sevoflurano a 4%.',
          'Elevar cabecera 15–30°, verificar ausencia de compresión yugular/flexión cervical, administrar osmoterapia (Manitol 20% 0.5–1 g/kg IV o Salina Hipertónica al 3%), hiperventilación leve transitoria (EtCO2 30–32 mmHg) y cambiar a TIVA (Propofol/Remifentanilo).',
          'Infundir 2 litros de solución hipotónica (Dextrosa 5% en agua).',
          'Permitir hipoventilación para subir EtCO2 a 55 mmHg.'
        ],
        correctIndex: 1,
        explanation: 'Los anestésicos volátiles (> 1 CAM) producen vasodilatación cerebral aumentando el volumen sanguíneo cerebral; pasar a Propofol reduce tanto CMRO2 como flujo sanguíneo cerebral. La osmoterapia (Manitol o SSH), el drenaje venoso cervical libre y la hipocapnia moderada transitoria desinflaman rápidamente el cerebro tenso.',
        keyLearningPoint: 'Antes de administrar fármacos ante un "cerebro tenso", verifica siempre mecánica básica: cabecera elevada, tubo sin fijación circunferencial apretada al cuello, PEEP mínima y EtCO2 no elevado.'
      },
      {
        id: 'nc3',
        prompt: '¿Por qué debe evitarse una hiperventilación agresiva prolongada (PaCO2 < 25 mmHg) tras resolver la emergencia inicial?',
        options: [
          'Porque aumenta demasiado el flujo sanguíneo cerebral provocando edema.',
          'Porque la vasoconstricción cerebral extrema induce isquemia tisular cerebral focal y empeora el pronóstico neurológico.',
          'Porque provoca hiperkalemia instantánea.',
          'Porque disminuye el efecto del Propofol.'
        ],
        correctIndex: 1,
        explanation: 'Cada 1 mmHg que baja la PaCO2 reduce el flujo sanguíneo cerebral ~3–4%. Por debajo de 25–28 mmHg la vasoconstricción intensa compromete la oxigenación del tejido cerebral perilesional (penumbra isquémica).',
        keyLearningPoint: 'La hiperventilación moderada (PaCO2 30–35 mmHg) es un puente de rescate temporal mientras actúa la osmoterapia o la descompresión quirúrgica.'
      },
      {
        id: 'nc4',
        prompt: '¿Qué solución de mantenimiento intravenoso está CONTRAINDICADA en neuroanestesia por empeorar el edema cerebral celular?',
        options: [
          'Solución Salina Isotónica al 0.9%.',
          'Soluciones hipotónicas o glucosadas libres (Dextrosa al 5% en agua o Ringer diluido), que reducen la osmolaridad plasmática y aumentan el edema neuronal.',
          'Plasmalyte balanceado.',
          'Solución Salina Hipertónica al 3%.'
        ],
        correctIndex: 1,
        explanation: 'La osmolaridad plasmática es el principal determinante del movimiento de agua a través de la barrera hematoencefálica intacta; las soluciones hipotónicas o con dextrosa pura disminuyen la osmolaridad agravando el edema cerebral.',
        keyLearningPoint: 'En neuroanestesia mantén normovolemia con líquidos isotónicos/normoosmolares (NaCl 0.9%) evitando estrictamente soluciones hipotónicas e hipo-osmolares.'
      }
    ],
    debriefing: {
      takeawaySummary: 'El manejo del cerebro tenso e hipertensión intracraneana aguda exige revisar drenaje venoso y ventilación, pasar de halogenados altos a Propofol, aplicar osmoterapia (Manitol o Salina Hipertónica) e hiperventilación moderada temporal sin desplomar la PAM ni usar soluciones hipotónicas.',
      guidelineReference: 'Guías SNACC (Society for Neuroscience in Anesthesiology and Critical Care) y Brain Trauma Foundation.',
      authorPearls: 'Cuando el cirujano dice "el cerebro está duro", mira primero el cuello del paciente, el EtCO2 y el dial del halogenado antes de correr por el manitol.'
    }
  },
  {
    id: 'edu-case-extubation-laryngospasm',
    title: 'Laringoespasmo Refractario y Edema Pulmonar Post-Obstructivo al Despertar',
    blindTitle: 'Estertor Inspiratorio, Esfuerzo Paradojal y Desaturación Súbita Post-Extubación',
    category: 'Vía Aérea',
    difficulty: 'Avanzado',
    patient: 'Masculino de 24 años, 82 kg, musculoso y atlético, ASA I.',
    surgery: 'Septorrinoplastia funcional con taponamiento nasal bilateral.',
    timeInSurgery: 'Minuto 2 tras extubación en plano intermedio',
    initialVitals: {
      fc: 134,
      paSystolic: 152,
      paDiastolic: 92,
      paMean: 112,
      spo2: 74,
      etco2: 0,
      temp: 36.5,
      fr: 30,
      ecgRhythm: 'Taquicardia sinusal severa por hipoxia aguda',
      ecgLead: 'DII'
    },
    ecgStripType: 'sinus-tach',
    ecgFindingDescription: 'Taquicardia sinusal a 134 lpm con caída brusca de SpO2 al 74% y ausencia completa de trazo capnográfico pese a vigorosos movimientos torácicos.',
    criticalContext: 'Dos minutos después de retirar el tubo endotraqueal durante un plano anestésico superficial tras aspirar secreciones sanguinolentas orofaríngeas, el paciente emite un estridor agudo seguido de silencio respiratorio absoluto. Presenta retracción supraesternal severa, movimiento paradójico toracoabdominal, ausencia de curva de EtCO2 y descenso rápido de la saturación a 74%.',
    questions: [
      {
        id: 'ls1',
        prompt: 'Ante este cuadro inmediatamente posterior a la extubación, ¿cuál es el diagnóstico más probable y la primera secuencia de maniobras no farmacológicas de rescate?',
        options: [
          'Tromboembolismo pulmonar masivo; iniciar anticoagulación.',
          'Laringoespasmo completo; retirar estímulo nocivo, aplicar tracción mandibular vigorosa (maniobra de Larson en muesca retromandibular) y CPAP con O2 al 100% mediante mascarilla facial sellada a dos manos.',
          'Parálisis residual por exceso de Sugammadex.',
          'Broncoespasmo leve; esperar 5 minutos a que respire por la nariz.'
        ],
        correctIndex: 1,
        explanation: 'El cierre reflejo sostenido de las cuerdas vocales tras extubación en plano II (excitación) causa obstrucción total con ausencia de EtCO2 y esfuerzo respiratorio vigoroso. La maniobra de Larson (presión firme en el punto del laringoespasmo detrás del lóbulo auricular con subluxación mandibular) más CPAP con O2 al 100% rompe la mayoría de los episodios leves/moderados.',
        keyLearningPoint: 'No intentes ventilar con presión positiva violenta contra una glotis completamente cerrada sin sellado ni CPAP: insuflarás el estómago aumentando el riesgo de regurgitación.'
      },
      {
        id: 'ls2',
        prompt: 'La SpO2 sigue cayendo hacia 65% pese a Larson y CPAP efectivo. ¿Cuál es la intervención farmacológica inmediata para romper el laringoespasmo?',
        options: [
          'Salbutamol inhalado como única medida.',
          'Propofol en dosis subhipnótica/profundizadora (0.5–1 mg/kg IV) y/o Succinilcolina en dosis de rescate (0.1–0.5 mg/kg IV o 1–2 mg/kg IM si no hay vía, asociada a Atropina si bradicardia).',
          'Flumazenil 0.5 mg IV.',
          'Naloxona 0.4 mg IV inmediata.'
        ],
        correctIndex: 1,
        explanation: 'Cuando el espasmo glótico completo es refractario y la desaturación progresa hacia bradicardia hipóxica, se debe profundizar con Propofol (0.5–1 mg/kg IV) y/o administrar Succinilcolina a dosis baja (0.2–0.5 mg/kg IV) para relajar de inmediato las cuerdas vocales y permitir la ventilación/reintubación.',
        keyLearningPoint: 'Siempre ten cargada o disponible Succinilcolina y Propofol al momento de extubar cirugías de ORL/vía aérea; segundos de retraso en un paciente hipóxico precipitan paro bradicárdico.'
      },
      {
        id: 'ls3',
        prompt: 'Una vez roto el laringoespasmo y restablecida la ventilación, sale líquido espumoso rosado por la boca/tubo y la SpO2 no supera 88% con FiO2 100%. ¿Qué complicación secundaria acaba de desarrollarse?',
        options: [
          'Insuficiencia cardíaca hipertensiva crónica.',
          'Edema Pulmonar por Presión Negativa (Post-Obstructivo) provocado por los esfuerzos inspiratorios vigorosos contra una glotis cerrada.',
          'Neumonía bacteriana adquirida en el quirófano.',
          'Perforación esofágica.'
        ],
        correctIndex: 1,
        explanation: 'Los pacientes jóvenes y musculosos pueden generar presiones intratorácicas negativas extremas (-50 a -100 cmH2O) al inspirar contra la glotis obstruida, aumentando el retorno venoso y el gradiente hidrostático capilar pulmonar con trasudado alveolar hemático/espumoso.',
        keyLearningPoint: 'El edema pulmonar por presión negativa (EPPN) es típico en varones jóvenes atléticos que desarrollan laringoespasmo post-extubación.'
      },
      {
        id: 'ls4',
        prompt: '¿Cuál es el tratamiento adecuado del Edema Pulmonar por Presión Negativa confirmado en la sala de recuperación?',
        options: [
          'Toracocentesis bilateral urgente.',
          'Soporte de oxigenación con presión positiva (CPAP/PEEP 5–10 cmH2O o VMNI según severidad), posición semisentada y observación estrecha; suele resolver en 12–24 horas.',
          'Infundir 3 litros de solución salina para subir la precarga.',
          'Administrar protamina intravenosa.'
        ],
        correctIndex: 1,
        explanation: 'La base terapéutica del EPPN es mantener la permeabilidad aérea y aplicar presión positiva al final de la espiración (CPAP/PEEP) que recluta alvéolos y revierte el gradiente hidrostático. Los diuréticos tienen papel secundario y solo si hay sobrecarga hídrica confirmada.',
        keyLearningPoint: 'La PEEP/CPAP y la vigilancia respiratoria por 12–24 h resuelven la inmensa mayoría de los edemas pulmonares post-obstructivos sin secuelas.'
      }
    ],
    debriefing: {
      takeawaySummary: 'El laringoespasmo post-extubación ocurre frecuentemente tras manipulación faríngea con sangre/secreciones en plano superficial. Se rescata con tracción mandibular + CPAP O2 100%, Propofol y/o dosis baja de Succinilcolina. Si el paciente realizó esfuerzos inspiratorios intensos contra glotis cerrada, vigila la aparición inmediata de Edema Pulmonar por Presión Negativa.',
      guidelineReference: 'Guías DAS de Extubación y Manejo de Obstrucción Post-Anestésica.',
      authorPearls: 'En cirugía nasal con taponamiento bilateral, extuba o bien bien despierto con reflejos íntegros tras aspirar cuidadosamente antes, o en plano profundo: el plano intermedio con sangre en faringe es la receta clásica del laringoespasmo.'
    }
  }
];
