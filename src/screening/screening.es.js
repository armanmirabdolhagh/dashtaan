// Spanish screening module (Español)
// 16 validated clinical instruments, 144 questions and result interpretations

export const SCREENING_CARDS = {
  "phq9": {
    "title": "Depresión (PHQ-9)",
    "desc": "9 preguntas cortas sobre tu ánimo y tus ganas de hacer cosas en las últimas 2 semanas."
  },
  "gad7": {
    "title": "Ansiedad (GAD-7)",
    "desc": "7 preguntas cortas sobre la preocupación y la tensión en las últimas 2 semanas."
  },
  "iof": {
    "title": "Riesgo de osteoporosis (IOF)",
    "desc": "18 preguntas de sí o no de la Fundación Internacional de Osteoporosis."
  },
  "cvd": {
    "title": "Riesgo cardiovascular",
    "desc": "Tensión arterial, tabaco, diabetes y antecedentes familiares."
  },
  "perinatal": {
    "title": "Salud mental posparto",
    "desc": "Preguntas sobre depresión (Whooley) y ansiedad (GAD-2) después del parto."
  },
  "thyroid": {
    "title": "Síntomas de tiroides",
    "desc": "Síntomas de una tiroides que trabaja de menos (hipotiroidismo) o de más (hipertiroidismo)."
  },
  "breast": {
    "title": "Señales de alerta en las mamas",
    "desc": "Señales en las mamas por las que debe verte un médico."
  },
  "uterine": {
    "title": "Útero y sangrado",
    "desc": "Sangrados fuera de lo normal y factores de riesgo de cáncer de endometrio."
  },
  "cervical": {
    "title": "Citología (Papanicolaou) y VPH: cuándo te toca",
    "desc": "Cada cuánto conviene hacerte la prueba según tu edad y tus antecedentes."
  },
  "findrisc": {
    "title": "Riesgo de diabetes tipo 2 (FINDRISC)",
    "desc": "Calcula, sin análisis, tu riesgo de tener diabetes tipo 2 en los próximos 10 años."
  },
  "padfinder": {
    "title": "Encuentra tu compresa (toalla sanitaria)",
    "desc": "6 preguntas sobre tu sangrado, tu piel y tu ropa interior."
  },
  "psst": {
    "title": "Síntomas premenstruales (PSST)",
    "desc": "19 preguntas sobre el SPM de moderado a grave y el trastorno disfórico premenstrual (TDPM)."
  },
  "hmb": {
    "title": "Sangrado menstrual abundante (HMB)",
    "desc": "6 preguntas para saber si sangras demasiado y si hay riesgo de anemia."
  },
  "mrs": {
    "title": "Escala de valoración de la menopausia (MRS)",
    "desc": "11 preguntas sobre los síntomas físicos, psicológicos y urogenitales."
  },
  "endo": {
    "title": "Dolor pélvico y endometriosis (4D)",
    "desc": "6 preguntas sobre el dolor de regla, en las relaciones sexuales y al defecar u orinar."
  },
  "isi": {
    "title": "Índice de severidad del insomnio (ISI)",
    "desc": "7 preguntas sobre cómo te duermes, cómo duermes y cómo te afecta durante el día."
  },
  "threeiq": {
    "title": "Pérdidas de orina (3IQ)",
    "desc": "3 preguntas para saber si ocurren por esfuerzo, por urgencia o por las dos cosas."
  }
};

export const YESNO_SCALE = [
  "Sí",
  "No"
];

export const SELF_HARM_NOTE = "Si tienes pensamientos de hacerte daño o sientes que estarías mejor muerta, tómatelo en serio, por favor. No es una señal de debilidad. Habla cuanto antes con un médico, un psicólogo u otro profesional de la salud; contárselo a alguien en quien confíes también es un paso importante. Si crees que podrías hacerte daño ahora mismo, llama al número de emergencias de tu país o ve a urgencias. No estás sola.";

export const LIKERT4_RESULT = {
  "aboveCutoff": "Esta puntuación indica síntomas importantes: conviene que consultes a un médico, un psicólogo u otro profesional de la salud.",
  "nearCutoff": "Tus síntomas son leves. Hablar con alguien puede ayudar: una persona de confianza, un médico o un psicólogo.",
  "belowCutoff": "Tu puntuación es baja. Aun así, si estás angustiada o no puedes más, siempre es buena idea hablar con un profesional de la salud."
};

export const YESNO_RESULT = {
  "iof": {
    "shape": "anyYes",
    "emptyMsg": "No has marcado ningún factor de riesgo importante de osteoporosis. Sigue cuidando tus huesos con una alimentación equilibrada y ejercicio de fuerza.",
    "flaggedMsg": "Según la IOF, responder «Sí» no significa que tengas osteoporosis: señala factores de riesgo que vale la pena comentar con tu médico, para decidir si conviene hacer una densitometría ósea (DEXA).",
    "ageOnlyMsg": "La edad por sí sola no es motivo para pedir una densitometría ósea. Las guías de EE. UU. la recomiendan a todas las mujeres a partir de los 65 años, y antes, después de la menopausia, si hay otros factores de riesgo."
  },
  "breast": {
    "shape": "anyYes",
    "overrideNote": "Si tienes alguna de estas señales, aunque sea solo una, pide pronto cita para que un médico te examine. La mayoría de los cambios en las mamas son benignos, pero hay que revisarlos a tiempo.",
    "emptyBandLabel": "Sin señales de alerta",
    "emptyMsg": "No has marcado ninguna señal de alerta. Sigue con tu autoexploración mensual, mejor entre 3 y 5 días después de que termine la regla."
  },
  "cvd": {
    "shape": "countBands",
    "bands": [
      {
        "max": 1,
        "cls": "low",
        "msg": "Según tus respuestas, tienes pocos factores de riesgo. Esto no sustituye medir de verdad la tensión arterial y el colesterol: conviene revisarlos de vez en cuando."
      },
      {
        "max": 3,
        "cls": "moderate",
        "msg": "Tienes varios factores de riesgo. Conviene que un médico te revise la tensión arterial, el colesterol y el azúcar en sangre."
      },
      {
        "max": 99,
        "cls": "high",
        "msg": "Tienes muchos factores de riesgo cardiovascular. Pide cita cuanto antes con tu médico y hazte pruebas de tensión arterial, colesterol y azúcar en sangre."
      }
    ],
    "majorMsg": "Este factor, por sí solo, ya es importante para tu corazón. Conviene que te revisen la tensión arterial, el azúcar y el colesterol, y que comentes los resultados con un médico.",
    "extra": ""
  }
};

export const PER_TOOL_RESULT = {
  "thyroid": {
    "hypoLabel": "Síntomas de hipotiroidismo,",
    "hyperLabel": "Síntomas de hipertiroidismo",
    "hypoMsg": "Estos síntomas tienen muchas causas. Un análisis de sangre sencillo de TSH puede comprobar si la tiroides tiene que ver; vale la pena comentarlo con tu médico.",
    "hyperMsg": "Estos síntomas tienen muchas causas. Un análisis de sangre sencillo de TSH puede comprobar si la tiroides tiene que ver; vale la pena comentarlo con tu médico.",
    "noneMsg": "Tus respuestas no apuntan claramente a la tiroides. Si los síntomas siguen, un análisis de sangre de TSH puede descartar una alteración que todavía no dé señales claras."
  },
  "uterine": {
    "menoOverride": "Cualquier sangrado o manchado después de la menopausia (12 meses o más sin regla) tiene que valorarlo siempre un ginecólogo, y cuanto antes. Por favor, no lo dejes para más adelante.",
    "intermenstrualNote": "Manchar un poco durante la ovulación puede ser normal. Pero si el sangrado entre reglas se repite, ha empezado hace poco, es abundante o viene con dolor pélvico, pide cita para una revisión ginecológica.",
    "riskMsg": "Coméntale estos factores de riesgo a tu ginecólogo en tu próxima revisión.",
    "riskLabel": "Factores de riesgo",
    "emptyLabel": "Sin sangrado anormal ni factores de riesgo importantes",
    "emptyMsg": "No has marcado ningún sangrado anormal ni factores de riesgo importantes."
  },
  "endo": {
    "branches": [
      {
        "cls": "high",
        "title": "Señales que conviene revisar por posible endometriosis o adenomiosis",
        "lead": "El dolor de regla intenso que no se calma con los antiinflamatorios habituales, junto con dolor pélvico en otros momentos (en las relaciones sexuales, al defecar o al orinar), es un indicio clínico fuerte de endometriosis. El diagnóstico suele retrasarse varios años (los estudios describen promedios de unos 4 a 12 años); una valoración especializada evita sufrimiento innecesario.",
        "leadNoPeriodPain": "Los síntomas que marcaste, juntos, son un buen motivo para que un médico valore si hay endometriosis. El diagnóstico suele retrasarse varios años (los estudios describen promedios de unos 4 a 12 años); una valoración especializada evita sufrimiento innecesario.",
        "steps": [
          "Un especialista en endometriosis: busca un ginecólogo especializado en endometriosis o en cirugía ginecológica mínimamente invasiva (MIGS).",
          "Una prueba de imagen específica: la ecografía abdominal normal suele pasar por alto las lesiones profundas. Pide una ecografía transvaginal especializada en endometriosis o una resonancia pélvica con protocolo de endometriosis.",
          "Tratamiento: pregunta por los progestágenos o los anticonceptivos orales combinados tomados de forma continua para controlar el dolor (alivian los síntomas, pero no se ha demostrado que frenen el avance de la enfermedad), junto con fisioterapia especializada del suelo pélvico."
        ]
      },
      {
        "cls": "moderate",
        "title": "Síntomas que vale la pena comentar con un médico",
        "lead": "Marcaste síntomas propios del dolor pélvico crónico. No bastan para decir que hay endometriosis, pero un dolor pélvico crónico merece que lo valore un médico.",
        "leadBloatingOnly": "La hinchazón, las náuseas o los cambios intestinales alrededor de la regla son frecuentes y por sí solos no apuntan a endometriosis. Si te molestan o aparece también dolor, coméntalo en tu próxima consulta.",
        "steps": [
          "Apunta el dolor: registra en Dashtaan cuándo aparece y con qué intensidad a lo largo de tu ciclo.",
          "Consulta: habla con tu ginecólogo sobre tomar un antiinflamatorio antes de que empiece el dolor (naproxeno, de 24 a 48 horas antes del sangrado) y sobre hacerte una ecografía pélvica."
        ]
      },
      {
        "cls": "low",
        "title": "Sin señales de alarma de dolor pélvico",
        "lead": "Tus respuestas no encajan con lo típico del dolor pélvico crónico ni de la endometriosis.",
        "steps": [
          "Más adelante: repite el cuestionario si en algún ciclo tienes un dolor repentino, un dolor que te impide hacer tu vida normal o uno que no se calma con analgésicos."
        ]
      }
    ],
    "flaggedHeading": "Lo que marcaste:",
    "stepsHeading": "Qué hacer ahora:"
  },
  "hmb": {
    "branches": [
      {
        "cls": "high",
        "title": "Sangrado abundante y riesgo alto de anemia",
        "lead": "Tus respuestas indican que pierdes más sangre de lo normal, y eso probablemente está agotando tus reservas de hierro. El sangrado abundante tiene tratamiento: no hay que verlo como normal ni aguantarlo en silencio.",
        "steps": [
          "Análisis de sangre: pide un hemograma completo y la ferritina para ver si te falta hierro.",
          "Ecografía pélvica: para ver si hay una causa en el útero (miomas, pólipos o adenomiosis).",
          "Tratamiento: pregunta qué opciones tienes (ácido tranexámico, antiinflamatorios durante la regla o un DIU hormonal).",
        "Antecedentes de sangrado: si tus reglas son abundantes desde la primera, si has sangrado mucho tras una extracción dental, una cirugía o un parto, si te salen moretones con facilidad o te sangra la nariz durante mucho rato, o si alguien de tu familia tiene un trastorno de la coagulación, pregunta si hace falta una prueba de coagulación."
        ]
      },
      {
        "cls": "moderate",
        "title": "Posible sangrado abundante",
        "lead": "Sangras más de lo habitual, durante más días, o tanto que te impide trabajar, hacer ejercicio o hacer tu vida diaria. En cualquiera de los casos, coméntalo en tu próxima consulta ginecológica.",
        "steps": [
          "Análisis de sangre: revisa la ferritina y la hemoglobina para evitar que te falte hierro de forma crónica.",
          "Lleva la cuenta: anota cuántas compresas (toallas) o tampones empapas del todo en cada regla, para tener datos precisos.",
        "Antecedentes de sangrado: si tus reglas son abundantes desde la primera, si has sangrado mucho tras una extracción dental, una cirugía o un parto, si te salen moretones con facilidad o te sangra la nariz durante mucho rato, o si alguien de tu familia tiene un trastorno de la coagulación, pregunta si hace falta una prueba de coagulación."
        ]
      },
      {
        "cls": "low",
        "title": "Tu sangrado está dentro de lo normal",
        "lead": "Por tus respuestas, no parece que pierdas demasiada sangre ni que tengas un riesgo alto de anemia.",
        "steps": [
          "Lo de siempre: sigue tomando suficiente hierro y vitamina C en tu alimentación."
        ]
      },
      {
        "cls": "moderate",
        "title": "Tu sangrado no parece abundante, pero conviene revisar tus síntomas",
        "lead": "El cansancio intenso, el mareo, la debilidad, la palidez o la falta de aire pueden tener muchas causas. Una es la falta de hierro, que puede aparecer aunque tus reglas no sean abundantes.",
        "steps": [
          "Análisis de sangre: pide un hemograma completo y la ferritina, que puede mostrar que te falta hierro antes de que llegues a tener anemia.",
          "Si los resultados son normales: pide que busquen otras causas, sobre todo si los síntomas continúan.",
          "No esperes: si te desmayas, te duele el pecho o te falta el aire incluso en reposo, busca atención de urgencia enseguida."
        ]
      }
    ],
    "flaggedHeading": "Lo que marcaste:",
    "stepsHeading": "Qué hacer ahora:"
  },
  "isi": {
    "branches": [
      {
        "cls": "low",
        "title": "Sin insomnio significativo",
        "lead": "Duermes bien y tardas en dormirte lo que se considera normal.",
        "steps": [
          "Horarios: acuéstate y levántate siempre a la misma hora, también los fines de semana.",
          "Habitación a oscuras: así tu cuerpo produce mejor la melatonina."
        ]
      },
      {
        "cls": "mild",
        "title": "Insomnio leve",
        "lead": "Tienes problemas leves de sueño. Con algunos cambios de hábitos ahora puedes evitar que se vuelvan crónicos.",
        "steps": [
          "Cafeína: evítala (café, bebidas energéticas, chocolate negro) después de las 14:00.",
          "Los 20 minutos: si llevas más de 20 minutos despierta en la cama, sal de la habitación y lee con poca luz hasta que te entre sueño.",
          "Pantallas: apágalas al menos 1 hora antes de dormir."
        ]
      },
      {
        "cls": "moderate",
        "title": "Insomnio moderado",
        "lead": "Dormir mal está afectando claramente a tu energía, tu concentración y tu ánimo durante el día. Conviene que lo valore un médico.",
        "steps": [
          "Hormonas: en las mujeres, el insomnio a menudo tiene que ver con la bajada de progesterona al final de la fase lútea, los sofocos de la menopausia o la ansiedad. Quizá te sirva responder también el GAD-7 o el MRS.",
          "Terapia cognitivo-conductual para el insomnio (TCC-I): es el tratamiento de referencia para volver a dormir bien sin depender de medicamentos.",
          "Médico: pregunta si conviene medir la ferritina y el magnesio y descartar una apnea del sueño."
        ]
      },
      {
        "cls": "high",
        "title": "Insomnio grave",
        "lead": "Dormir tan mal es una carga importante para tu salud física y mental, y necesita seguimiento médico.",
        "steps": [
          "Especialista: pide cita con un médico especialista en sueño o un psiquiatra.",
          "No te automediques: los sedantes sin receta, tomados sin control, alteran el sueño profundo y la fase REM, y no te dejan descansar de verdad.",
          "Vacía la cabeza: escribe lo que te preocupa antes de acostarte, para darle menos vueltas por la noche."
        ]
      }
    ],
    "flaggedHeading": "",
    "stepsHeading": "Qué hacer ahora:"
  },
  "psst": {
    "branches": [
      {
        "cls": "high",
        "title": "Compatible con un trastorno disfórico premenstrual (TDPM)",
        "lead": "Tus síntomas son intensos y te afectan mucho en los días antes de la regla. El TDPM es un trastorno neurobiológico reconocido y responde bien a tratamientos médicos específicos.",
        "steps": [
          "Registro diario: rellena el formulario DRSP en Dashtaan durante al menos 2 ciclos seguidos. Para diagnosticar un TDPM hacen falta registros hechos día a día, y Dashtaan resume con ellos el patrón premenstrual para tu médico.",
          "Especialista: habla de esto con un ginecólogo o un psiquiatra. Los tratamientos de primera línea incluyen los ISRS (a diario o solo en la segunda mitad del ciclo) o una supresión hormonal específica.",
          "Hábitos: la semana antes de la regla, reduce la cafeína, el azúcar refinado y la sal. El magnesio, solo con supervisión médica. No tomes dosis altas de vitamina B6: sin indicación médica, menos de 12 mg al día en total, contando los alimentos. Las dosis altas durante mucho tiempo pueden dañar los nervios."
        ]
      },
      {
        "cls": "moderate",
        "title": "SPM de moderado a grave",
        "lead": "Tus síntomas físicos y de ánimo antes de la regla son claros y afectan a tu vida diaria.",
        "steps": [
          "Alimentación: en la fase lútea, da prioridad a los carbohidratos complejos para mantener estable el azúcar en sangre.",
          "Suplementos: el calcio diario (1000–1200 mg) puede aliviar los síntomas del SPM. No tomes dosis altas de vitamina B6: sin indicación médica, menos de 12 mg al día en total, contando los alimentos.",
          "Consulta: si los síntomas empeoran o afectan a tu trabajo, habla con tu ginecólogo."
        ]
      },
      {
        "cls": "low",
        "title": "Síntomas premenstruales leves",
        "lead": "Lo que notas antes de la regla está dentro de lo habitual y no te altera demasiado.",
        "steps": [
          "Cuídate: los últimos días antes de la regla, da prioridad a dormir con regularidad, beber agua y hacer ejercicio moderado."
        ]
      }
    ],
    "flaggedHeading": "",
    "stepsHeading": "Qué hacer ahora:"
  },
  "cervical": {
    "chain": [
      {
        "cls": "low",
        "msg": "Si te quitaron el útero y el cuello uterino (histerectomía total) y no fue por un cáncer ni por una lesión precancerosa grave, por lo general ya no necesitas el cribado de cuello uterino. Si más adelante tienes algún sangrado o manchado inesperado, consúltalo aparte con tu médico."
      },
      {
        "cls": null,
        "msg": "La edad para empezar el cribado no depende de si has tenido relaciones sexuales: las guías lo empiezan a los 21 años. Si nunca las has tenido, tu riesgo es muy bajo; habla con un médico sobre cuándo empezar."
      },
      {
        "cls": "low",
        "msg": "El cribado de cuello uterino suele esperar hasta 6 a 12 semanas después del parto, salvo que tu obstetra te diga otra cosa."
      },
      {
        "cls": null,
        "msg": "No se recomienda el cribado antes de los 21 años, hayas tenido o no relaciones sexuales."
      },
      {
        "cls": null,
        "msg": "Si tienes una enfermedad que debilita las defensas, necesitas empezar antes con el cribado de cuello uterino y hacértelo más a menudo. Decide con tu médico cada cuánto."
      },
      {
        "cls": null,
        "msg": "Solo se puede dejar el cribado después de varias pruebas regulares con resultado normal. Como nunca te has hecho ninguna, pregunta a un médico o a una matrona."
      },
      {
        "cls": null,
        "msg": "Sigue con el cribado habitual hasta los 65 años. A partir de esa edad, si tus pruebas anteriores han sido normales (por ejemplo, tres citologías negativas seguidas), normalmente se puede dejar; decídelo con tu médico. Si no te hiciste pruebas regulares con resultado normal, pregunta si te toca una."
      },
      {
        "cls": null,
        "msg": "Sigue con el cribado habitual hasta los 65 años. A partir de esa edad, si tus pruebas anteriores han sido normales (por ejemplo, tres citologías negativas seguidas), normalmente se puede dejar; decídelo con tu médico."
      },
      {
        "cls": null,
        "msg": "Entre los 21 y los 29 años, las guías recomiendan una citología (Papanicolaou) cada 3 años. Si sangras después de las relaciones sexuales o entre reglas, no esperes al cribado: tiene que verte un médico."
      },
      {
        "cls": null,
        "msg": "Por tu edad y el tiempo que ha pasado desde la última, es probable que te toque una citología (Papanicolaou), sola o junto con la prueba del VPH. Pide cita."
      },
      {
        "cls": null,
        "msg": "Parece que tienes al día el cribado de cuello uterino. Confirma con tu médico cuándo te toca la próxima prueba."
      }
    ],
    "bandLabel": "Ahora no te toca ninguna prueba"
  }
};

export const SCREENING_TOOLS = {
  "psst": {
    "eyebrow": "Síndrome premenstrual y TDPM",
    "title": "Cuestionario de Detección de Síntomas Premenstruales (PSST)",
    "lead": "¿Tienes estos síntomas los días antes de la regla (fase lútea) y desaparecen poco después de que empiece el sangrado? Valora su intensidad en tus últimos ciclos.",
    "type": "custom",
    "options": [
      "Ninguno / Muy leve",
      "Leve",
      "Moderado",
      "Grave"
    ],
    "sections": [
      {
        "at": 0,
        "title": "Síntomas anímicos, conductuales y físicos"
      },
      {
        "at": 14,
        "title": "Impacto en el funcionamiento y la vida cotidiana"
      }
    ],
    "questions": [
      "Estado de ánimo depresivo, tristeza, desesperanza o sentimientos de inutilidad",
      "Ansiedad, tensión, nerviosismo o sensación de estar al límite",
      "Ganas de llorar, cambios repentinos de humor o mayor sensibilidad al rechazo",
      "Enojo persistente, irritabilidad o frecuentes conflictos interpersonales",
      "Menor interés en las actividades laborales o académicas",
      "Menor interés en las responsabilidades del hogar",
      "Menor interés en las actividades sociales y relaciones",
      "Dificultad para concentrarse o sensación de lentitud mental",
      "Fatiga, falta de energía o bajo rendimiento físico",
      "Cambios en el apetito, comer en exceso o antojos de alimentos específicos",
      "Insomnio o sueño interrumpido",
      "Hipersomnia o somnolencia excesiva",
      "Sensación de agobio o de no poder sobrellevar las cosas",
      "Síntomas físicos (sensibilidad en las mamas, dolores de cabeza, dolor muscular/articular, hinchazón abdominal o aumento de peso)",
      "¿Interfieren estos síntomas con tu productividad laboral o académica?",
      "¿Causan estos síntomas conflictos con tus colegas o compañeras de clase?",
      "¿Causan estos síntomas tensión con tu pareja o familia?",
      "¿Limitan estos síntomas tus actividades sociales o pasatiempos?",
      "¿Dificultan estos síntomas las responsabilidades o tareas del hogar?"
    ]
  },
  "mrs": {
    "eyebrow": "Evaluación de perimenopausia y menopausia",
    "title": "Escala de Valoración de la Menopausia (MRS)",
    "lead": "Durante el último mes, ¿en qué medida te ha afectado cada uno de estos síntomas? Esta escala internacional validada mide la gravedad en tres dominios clínicos.",
    "type": "custom",
    "options": [
      "Ninguno",
      "Leve",
      "Moderado",
      "Grave",
      "Muy grave"
    ],
    "max": 44,
    "sections": [
      {
        "at": 0,
        "title": "Síntomas somático-vegetativos"
      },
      {
        "at": 4,
        "title": "Síntomas psicológicos"
      },
      {
        "at": 8,
        "title": "Síntomas urogenitales"
      }
    ],
    "questions": [
      "Sofocos, sudoraciones repentinas o sudores nocturnos",
      "Molestias cardíacas (palpitaciones, aceleración del pulso u opresión en el pecho)",
      "Problemas para dormir (dificultad para conciliar el sueño, despertares durante la noche o despertar temprano)",
      "Molestias articulares y musculares (dolores, rigidez en las articulaciones)",
      "Estado de ánimo depresivo (sensación de desánimo, tristeza, falta de iniciativa o ganas de llorar)",
      "Irritabilidad (tensión nerviosa, agresividad o poca paciencia)",
      "Ansiedad (inquietud interna, sensación de pánico o preocupación inexplicable)",
      "Agotamiento físico y mental (menor rendimiento, fallos de memoria, falta de concentración)",
      "Problemas sexuales (cambios en el deseo sexual, menor satisfacción o dolor durante el coito)",
      "Problemas de vejiga (aumento de la frecuencia, urgencia o pérdidas de orina al toser o estornudar)",
      "Sequedad vaginal, ardor o irritación local"
    ]
  },
  "phq9": {
    "eyebrow": "Detección de depresión",
    "title": "Cuestionario de Salud del Paciente (PHQ-9)",
    "lead": "Durante las últimas 2 semanas, ¿con qué frecuencia te han molestado los siguientes problemas?",
    "type": "likert4",
    "options": [
      "Para nada",
      "Varios días",
      "Más de la mitad de los días",
      "Casi todos los días"
    ],
    "max": 27,
    "cutoff": 10,
    "selfHarmIndex": 8,
    "bands": [
      {
        "max": 4,
        "label": "Mínima",
        "cls": "low"
      },
      {
        "max": 9,
        "label": "Leve",
        "cls": "mild"
      },
      {
        "max": 14,
        "label": "Moderada",
        "cls": "moderate"
      },
      {
        "max": 19,
        "label": "Moderadamente grave",
        "cls": "high"
      },
      {
        "max": 27,
        "label": "Grave",
        "cls": "high"
      }
    ],
    "questions": [
      "Poco interés o placer en hacer las cosas",
      "Sensación de desánimo, depresión o desesperanza",
      "Dificultad para conciliar o mantener el sueño, o dormir demasiado",
      "Sensación de cansancio o falta de energía",
      "Poco apetito o comer en exceso",
      "Sentirte mal contigo misma — o sentir que eres un fracaso o que te has decepcionado a ti misma o a tu familia",
      "Dificultad para concentrarte en cosas tales como leer o ver la televisión",
      "Moverte o hablar tan despacio que otras personas hayan podido notarlo, o al contrario, estar tan inquieta o agitada que te has estado moviendo mucho más de lo habitual",
      "Pensamientos de que estarías mejor muerta, o de hacerte daño de alguna manera"
    ]
  },
  "gad7": {
    "eyebrow": "Detección de ansiedad",
    "title": "Escala del Trastorno de Ansiedad Generalizada (GAD-7)",
    "lead": "Durante las últimas 2 semanas, ¿con qué frecuencia te han molestado los siguientes problemas?",
    "type": "likert4",
    "options": [
      "Para nada",
      "Varios días",
      "Más de la mitad de los días",
      "Casi todos los días"
    ],
    "max": 21,
    "cutoff": 10,
    "nearCutoff": 8,
    "bands": [
      {
        "max": 4,
        "label": "Mínima",
        "cls": "low"
      },
      {
        "max": 9,
        "label": "Leve",
        "cls": "mild"
      },
      {
        "max": 14,
        "label": "Moderada",
        "cls": "moderate"
      },
      {
        "max": 21,
        "label": "Grave",
        "cls": "high"
      }
    ],
    "questions": [
      "Sentirse nerviosa, ansiosa o al límite",
      "No poder parar o controlar las preocupaciones",
      "Preocuparse demasiado por diferentes cosas",
      "Dificultad para relajarse",
      "Estar tan inquieta que resulta difícil permanecer quieta",
      "Sentirse fácilmente disgustada o irritable",
      "Sentir miedo, como si algo terrible fuera a suceder"
    ]
  },
  "hmb": {
    "eyebrow": "Evaluación de pérdida de sangre menstrual",
    "title": "Detección de Sangrado Menstrual Abundante (HMB)",
    "lead": "Una regla que te impide hacer tu vida diaria o te deja agotada no es normal. Estas 6 preguntas (basadas en las guías de ACOG y CDC) ayudan a saber si conviene que un médico valore tu sangrado.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Patrones de volumen y duración del sangrado"
      },
      {
        "at": 4,
        "title": "Impacto en la vida diaria y síntomas de anemia"
      }
    ],
    "questions": [
      "Los días que más sangras, ¿tienes que cambiarte la compresa (toalla) o el tampón cada 1 o 2 horas porque está completamente empapado?",
      "¿Usas doble protección (por ejemplo, tampón y compresa a la vez, o dos compresas) o te despiertas por la noche para cambiarte y no manchar?",
      "¿Expulsas coágulos grandes (de más de 2,5 cm o como una moneda)?",
      "¿La regla te suele durar más de 7 días?",
      "¿La regla te impide trabajar, hacer ejercicio o hacer tu vida social?",
      "Durante la regla o después, ¿tienes mucho cansancio, mareo, debilidad, palidez o te falta el aire con un esfuerzo pequeño?"
    ]
  },
  "iof": {
    "eyebrow": "Evaluación del riesgo de osteoporosis",
    "title": "Test de Riesgo de Osteoporosis en Un Minuto (IOF)",
    "lead": "18 preguntas de sí o no de la Fundación Internacional de Osteoporosis (IOF). Responder «sí» no significa que tengas osteoporosis, pero señala factores de riesgo importantes.",
    "type": "yesno",
    "questions": [
      "¿A alguno de tus padres le diagnosticaron osteoporosis o se fracturó un hueso tras una caída leve (desde su propia altura o menos)?",
      "¿Alguno de tus padres tenía «joroba de viuda» (curvatura pronunciada de la columna vertebral)?",
      { "text": "¿Tienes 40 años de edad o más?", "group": "age" },
      "¿Te has fracturado alguna vez un hueso tras una caída leve durante tu vida adulta?",
      "¿Te caes con frecuencia (más de una vez en el último año) o temes caerte debido a debilidad o fragilidad física?",
      "Después de los 40 años, ¿has perdido más de 3 cm (1,2 pulgadas) de estatura?",
      "¿Tienes bajo peso (índice de masa corporal / IMC inferior a 19 kg/m²)?",
      "¿Has tomado alguna vez medicamentos corticosteroides orales (como prednisona o cortisona) durante más de 3 meses consecutivos?",
      "¿Te han diagnosticado alguna vez artritis reumatoide?",
      "¿Te han diagnosticado alguna vez hiperactividad de la glándula tiroides o paratiroides (hipertiroidismo o hiperparatiroidismo)?",
      "Si tienes 45 años o más: ¿Tu menopausia ocurrió antes de los 45 años?",
      "¿Se han interrumpido alguna vez tus menstruaciones durante 12 meses consecutivos (por una causa distinta a embarazo, menopausia o histerectomía)?",
      "¿Te extirparon los ovarios quirúrgicamente antes de los 50 años sin terapia de reemplazo hormonal (TRH)?",
      "¿Consumes alcohol de forma regular en cantidades superiores a 2 unidades estándar al día?",
      "¿Fumas actualmente o has fumado cigarrillos alguna vez?",
      "¿Tu nivel de actividad física diaria es inferior a 30 minutos al día (tareas del hogar, caminar, correr, jardinería)?",
      "¿Evitas la leche o los productos lácteos sin tomar suplementos de calcio?",
      "¿Pasas menos de 10 minutos al día al aire libre sin tomar suplementos de vitamina D?"
    ]
  },
  "cvd": {
    "eyebrow": "Evaluación del riesgo cardiovascular",
    "title": "Lista de Factores de Riesgo Cardiovascular",
    "lead": "Se basa en los principales factores de riesgo de las guías de la OMS. No calcula un porcentaje; te da un resumen para comentar con tu médico.",
    "type": "yesno",
    "questions": [
      "¿Tienes 40 años de edad o más?",
      { "text": "Si te has medido la presión arterial, ¿tu presión sistólica ha superado los 140 mmHg?", "group": "major" },
      "¿Fumas actualmente o dejaste de fumar hace menos de un año?",
      { "text": "¿Tienes diabetes o te ha indicado un médico que tus niveles de azúcar en sangre están elevados?", "group": "major" },
      "¿Algún progenitor o hermano/a tuvo una enfermedad cardíaca prematura o un accidente cerebrovascular (antes de los 55 años en hombres o antes de los 65 en mujeres)?",
      "¿Tienes sobrepeso u obesidad?",
      "¿Realizas menos de 30 minutos de actividad física al día?",
      "¿Tu menopausia ocurrió de manera prematura (antes de los 45 años) o te han extirpado quirúrgicamente los ovarios?"
    ]
  },
  "perinatal": {
    "eyebrow": "Detección de salud mental posparto",
    "title": "Depresión y Ansiedad Posparto (Whooley + GAD-2)",
    "lead": "Combina dos cuestionarios cortos para después del parto: uno sobre depresión (preguntas de Whooley) y otro sobre ansiedad (GAD-2), como recomiendan las guías británicas NICE.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Cribado de depresión (Preguntas de Whooley)"
      },
      {
        "at": 3,
        "title": "Cribado de ansiedad (GAD-2)"
      }
    ],
    "questions": [
      "Durante el último mes, ¿te ha molestado a menudo sentirte desanimada, deprimida o desesperanzada?",
      "Durante el último mes, ¿te ha molestado a menudo tener poco interés o placer al hacer las cosas?",
      "Si respondiste \"Sí\" a alguna de las preguntas anteriores: ¿Es esto algo para lo que sientes que necesitas o te gustaría recibir ayuda?",
      {
        "text": "Durante las últimas 2 semanas, ¿con qué frecuencia te has sentido nerviosa, ansiosa o al límite?",
        "options": [
          "Para nada",
          "Varios días",
          "Más de la mitad de los días",
          "Casi todos los días"
        ]
      },
      {
        "text": "Durante las últimas 2 semanas, ¿con qué frecuencia no has podido parar o controlar las preocupaciones?",
        "options": [
          "Para nada",
          "Varios días",
          "Más de la mitad de los días",
          "Casi todos los días"
        ]
      }
    ]
  },
  "thyroid": {
    "eyebrow": "Patrones de síntomas tiroideos",
    "title": "Lista de Control de Síntomas Tiroideos",
    "lead": "No es una puntuación médica oficial: solo te ayuda a ver si tus síntomas se parecen más a los de una tiroides lenta (hipotiroidismo) o acelerada (hipertiroidismo), para hablar con tu médico sobre qué análisis hacer.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Patrón de síntomas de hipotiroidismo (tiroides hipoactiva)"
      },
      {
        "at": 8,
        "title": "Patrón de síntomas de hipertiroidismo (tiroides hiperactiva)"
      }
    ],
    "questions": [
      {
        "text": "¿Tienes un cansancio constante, sin explicación, o poca energía?",
        "group": "hypo"
      },
      {
        "text": "¿Has aumentado de peso sin cambios en tu dieta o actividad física?",
        "group": "hypo"
      },
      {
        "text": "¿Tienes frío más a menudo que la gente que te rodea?",
        "group": "hypo"
      },
      {
        "text": "¿Tienes la piel más seca de lo normal o se te cae más el pelo?",
        "group": "hypo"
      },
      {
        "text": "¿Tienes estreñimiento a menudo?",
        "group": "hypo"
      },
      {
        "text": "¿Tus reglas se han vuelto más abundantes o irregulares?",
        "group": "hypo"
      },
      {
        "text": "¿Te notas desanimada, lenta para pensar o con la memoria nublada?",
        "group": "hypo"
      },
      {
        "text": "¿Tienes la voz claramente ronca o hinchazón en la parte delantera del cuello?",
        "group": "hypo"
      },
      {
        "text": "¿Has perdido peso sin esperarlo y sin hacer dieta?",
        "group": "hyper"
      },
      {
        "text": "¿Tienes palpitaciones o el pulso acelerado en reposo?",
        "group": "hyper"
      },
      {
        "text": "¿Te tiemblan las manos o tienes debilidad o temblor en los músculos?",
        "group": "hyper"
      },
      {
        "text": "¿Estás más nerviosa, irritable o ansiosa de lo normal?",
        "group": "hyper"
      },
      {
        "text": "¿Llevas mal el calor o sudas demasiado?",
        "group": "hyper"
      },
      {
        "text": "¿Tus reglas se han vuelto claramente más ligeras o menos frecuentes?",
        "group": "hyper"
      },
      {
        "text": "¿Te cuesta desde hace tiempo dormirte o mantener el sueño?",
        "group": "hyper"
      },
      {
        "text": "¿Tienes una hinchazón visible en el cuello o los ojos saltones?",
        "group": "hyper"
      }
    ]
  },
  "breast": {
    "eyebrow": "Señales de alerta en las mamas",
    "title": "Lista de Control de Señales de Alerta en las Mamas",
    "lead": "Estos son los cambios en las mamas por los que debe examinarte un médico sin tardar.",
    "type": "yesno",
    "questions": [
      "¿Has notado un bulto nuevo o engrosamiento en la mama o en la zona de la axila?",
      "¿Ha habido un cambio evidente en el tamaño o la forma de alguna de tus mamas?",
      "¿Has notado hoyuelos, pliegues o textura de «piel de naranja» en la piel de tu mama?",
      "¿Tu pezón se ha invertido (hundido) recientemente o ha cambiado de posición?",
      "¿Tienes secreción espontánea (sanguinolenta, transparente o amarillenta) por un pezón sin necesidad de apretarlo?",
      "¿Tienes enrojecimiento persistente, erupción o descamación en la piel de la mama o en el pezón que no cicatriza?",
      "¿Sientes un dolor persistente y localizado en un punto específico de la mama que no cambia con las fases de tu ciclo?"
    ]
  },
  "uterine": {
    "eyebrow": "Útero y sangrado",
    "title": "Lista de Control de Sangrado Uterino Anormal y Factores de Riesgo",
    "lead": "Distingue el sangrado después de la menopausia del sangrado entre reglas, y repasa los factores de riesgo del endometrio.",
    "type": "yesno",
    "questions": [
      {
        "text": "Si ya has pasado la menopausia (12 meses o más sin regla): ¿has tenido algún sangrado o manchado, aunque fueran solo unas gotas?",
        "group": "override_menopause"
      },
      {
        "text": "Si todavía tienes la regla: ¿has sangrado o manchado varias veces entre una regla y otra?",
        "group": "override_intermenstrual"
      },
      {
        "text": "¿Tienes sobrepeso u obesidad?",
        "group": "risk"
      },
      {
        "text": "¿Tienes diabetes?",
        "group": "risk"
      },
      {
        "text": "¿Tienes Síndrome de Ovario Poliquístico (SOP)?",
        "group": "risk"
      },
      {
        "text": "¿Nunca has tenido un parto?",
        "group": "risk"
      },
      {
        "text": "¿Tomas actualmente o has tomado tamoxifeno con anterioridad?",
        "group": "risk"
      },
      {
        "text": "¿Tienes antecedentes familiares de cáncer de útero o colorrectal (Síndrome de Lynch)?",
        "group": "risk"
      }
    ]
  },
  "cervical": {
    "eyebrow": "Cribado de cáncer de cuello uterino",
    "title": "Guía de Tiempos para Papanicolaou y Detección de VPH",
    "lead": "Te dice cada cuánto conviene hacerte la prueba según tu edad, tus relaciones sexuales, un embarazo o una histerectomía, y las guías internacionales.",
    "type": "custom",
    "questions": [
      {
        "text": "¿Cuál es tu edad?",
        "options": [
          "Menos de 21 años",
          "De 21 a 29 años",
          "De 30 a 59 años",
          "60 años o más"
        ]
      },
      {
        "text": "¿Estás casada o has tenido alguna vez relaciones sexuales?",
        "options": [
          "Sí",
          "No"
        ]
      },
      {
        "text": "¿Te han hecho una histerectomía total (te quitaron también el cuello uterino) por una causa que no era un cáncer ni una lesión precancerosa grave?",
        "options": [
          "Sí",
          "No"
        ]
      },
      {
        "text": "¿Estás embarazada ahora?",
        "options": [
          "Sí",
          "No"
        ]
      },
      {
        "text": "¿Cuándo te hiciste la última citología (Papanicolaou) o prueba del VPH?",
        "options": [
          "Nunca me la he hecho",
          "Hace menos de 1 año",
          "Hace 1 a 3 años",
          "Hace más de 3 años"
        ]
      },
      {
        "text": "¿Tienes el sistema inmunitario debilitado (VIH positivo, trasplante de órganos o terapia inmunosupresora)?",
        "options": [
          "Sí",
          "No"
        ]
      }
    ]
  },
  "endo": {
    "eyebrow": "Dolor pélvico crónico",
    "title": "Dolor pélvico y endometriosis (4D)",
    "lead": "«Un dolor de regla intenso no es normal». Estas 6 preguntas repasan los cuatro tipos clásicos de dolor (las 4D: dismenorrea, dispareunia, disquecia y disuria) para saber si conviene que te vea un especialista.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Patrones de dolor asociados al ciclo"
      },
      {
        "at": 4,
        "title": "Dolor persistente y síntomas gastrointestinales"
      }
    ],
    "questions": [
      "¿El dolor de regla es tan intenso que los analgésicos habituales no lo calman y te obliga a faltar al trabajo, a clase o a tus actividades?",
      "¿Sientes un dolor punzante o profundo en la pelvis o el bajo vientre durante o después de las relaciones sexuales?",
      "Con la regla, ¿sientes un dolor intenso o punzadas en el recto, o dolor al defecar?",
      "Con la regla, ¿sientes ardor, espasmos en la vejiga o presión en la pelvis al orinar (sin que los análisis muestren infección de orina)?",
      "Fuera de la regla, ¿tienes dolor pélvico constante, dolor en la ingle o pesadez en el bajo vientre desde hace más de 6 meses?",
      "¿Se te hincha el vientre de golpe y mucho con la regla (lo que se conoce como «endo belly»), o tienes náuseas, diarrea o estreñimiento que van y vienen con el ciclo?"
    ]
  },
  "isi": {
    "eyebrow": "Evaluación de la calidad del sueño",
    "title": "Índice de Severidad del Insomnio (ISI)",
    "lead": "Piensa en cómo has dormido las últimas 2 semanas. Los cambios hormonales, el estrés y los hábitos de sueño influyen directamente en el resultado.",
    "type": "custom",
    "max": 28,
    "questions": [
      {
        "text": "Dificultad para conciliar el sueño (inicio del sueño):",
        "options": [
          "Ninguna",
          "Leve",
          "Moderada",
          "Grave",
          "Muy grave"
        ]
      },
      {
        "text": "Dificultad para mantener el sueño (despertares nocturnos):",
        "options": [
          "Ninguna",
          "Leve",
          "Moderada",
          "Grave",
          "Muy grave"
        ]
      },
      {
        "text": "Problemas de despertar precoz (despertar demasiado temprano e incapacidad para volver a dormir):",
        "options": [
          "Ninguna",
          "Leve",
          "Moderada",
          "Grave",
          "Muy grave"
        ]
      },
      {
        "text": "¿Qué tan satisfecha o insatisfecha estás con tu patrón actual de sueño?",
        "options": [
          "Muy satisfecha",
          "Satisfecha",
          "Neutral / Moderadamente insatisfecha",
          "Muy insatisfecha",
          "Totalmente insatisfecha"
        ]
      },
      {
        "text": "¿Hasta qué punto consideras que tu problema de sueño es evidente para los demás en términos de deteriorar tu calidad de vida?",
        "options": [
          "Para nada",
          "Un poco",
          "Algo",
          "Mucho",
          "Muchísimo"
        ]
      },
      {
        "text": "¿Qué tan preocupada o angustiada estás por tu problema actual de sueño?",
        "options": [
          "Para nada",
          "Un poco",
          "Algo",
          "Mucho",
          "Muchísimo"
        ]
      },
      {
        "text": "¿En qué medida interfiere tu problema de sueño con tu funcionamiento diario (fatiga, concentración, estado de ánimo)?",
        "options": [
          "Para nada",
          "Un poco",
          "Algo",
          "Mucho",
          "Muchísimo"
        ]
      }
    ]
  },
  "threeiq": {
    "eyebrow": "Salud de la vejiga y del suelo pélvico",
    "title": "Cuestionario de 3 Preguntas sobre Incontinencia Urinaria (3IQ)",
    "lead": "Las pérdidas de orina son frecuentes, casi siempre tienen buen tratamiento y no tienes que resignarte a vivir con ellas. Estas 3 preguntas ayudan a saber de qué tipo son.",
    "type": "custom",
    "questions": [
      {
        "text": "Durante los últimos 3 meses, ¿has tenido alguna pérdida involuntaria de orina (incluso unas pocas gotas)?",
        "options": [
          "Sí",
          "No"
        ]
      },
      {
        "text": "¿En qué situaciones suele ocurrir esta pérdida de orina?",
        "options": [
          "Al toser, estornudar, reír, saltar, hacer ejercicio o levantar objetos pesados",
          "Con una necesidad repentina e intensa de orinar o antes de poder llegar al baño",
          "En ambas situaciones (tanto con esfuerzo físico como con urgencia repentina)",
          "Sin una relación clara con el esfuerzo o la urgencia (p. ej., de forma continua o al dormir)"
        ]
      },
      {
        "text": "La mayor parte del tiempo, ¿en qué situación ocurre la pérdida con más frecuencia?",
        "options": [
          "Principalmente con actividad física, al toser, estornudar, reír o con cambios de postura",
          "Principalmente con una necesidad repentina y abrumadora de orinar",
          "Por igual en ambas situaciones",
          "En ninguna de las anteriores / presentación diferente"
        ]
      }
    ]
  },
  "findrisc": {
    "eyebrow": "Riesgo de diabetes tipo 2",
    "title": "Evaluación de Riesgo de Diabetes FINDRISC",
    "lead": "Esta escala finlandesa validada calcula, sin necesidad de análisis, la probabilidad de que tengas diabetes tipo 2 en los próximos 10 años.",
    "type": "weighted",
    "max": 26,
    "bands": [
      {
        "max": 6,
        "label": "Bajo",
        "cls": "low",
        "msg": "Tu riesgo a 10 años es bajo (1 de cada 100). Sigue cuidándote."
      },
      {
        "max": 11,
        "label": "Ligeramente elevado",
        "cls": "mild",
        "msg": "Tu riesgo es algo más alto de lo normal (1 de cada 25). Vale la pena revisar de vez en cuando tu glucosa en ayunas."
      },
      {
        "max": 14,
        "label": "Moderado",
        "cls": "moderate",
        "msg": "Tu riesgo es moderado (1 de cada 6). Pregunta a tu médico por un análisis de glucosa en ayunas o de hemoglobina glucosilada (HbA1c)."
      },
      {
        "max": 20,
        "label": "Alto",
        "cls": "high",
        "msg": "Tu riesgo es alto (1 de cada 3). Consulta a tu médico para hacerte un análisis de glucosa y recibir consejos de prevención."
      },
      {
        "max": 26,
        "label": "Muy alto",
        "cls": "high",
        "msg": "Tu riesgo es muy alto (1 de cada 2). Pide pronto cita con tu médico para hacerte pruebas (glucosa en ayunas o HbA1c)."
      }
    ],
    "questions": [
      {
        "text": "¿Cuál es tu edad?",
        "options": [
          {
            "label": "Menor de 45 años",
            "points": 0
          },
          {
            "label": "De 45 a 54 años",
            "points": 2
          },
          {
            "label": "De 55 a 64 años",
            "points": 3
          },
          {
            "label": "Mayor de 65 años",
            "points": 4
          }
        ]
      },
      {
        "text": "¿Cuál es tu Índice de Masa Corporal (IMC)?",
        "options": [
          {
            "label": "Menor de 25 kg/m²",
            "points": 0
          },
          {
            "label": "De 25 a 30 kg/m²",
            "points": 1
          },
          {
            "label": "Mayor de 30 kg/m²",
            "points": 3
          }
        ]
      },
      {
        "text": "¿Cuál es tu perímetro de cintura (medido a la altura del ombligo)?",
        "options": [
          {
            "label": "Menos de 80 cm (31,5 in)",
            "points": 0
          },
          {
            "label": "De 80 a 88 cm (31,5–34,5 in)",
            "points": 3
          },
          {
            "label": "Más de 88 cm (34,5 in)",
            "points": 4
          }
        ]
      },
      {
        "text": "¿Realizas al menos 30 minutos de actividad física al día?",
        "options": [
          {
            "label": "Sí",
            "points": 0
          },
          {
            "label": "No",
            "points": 2
          }
        ]
      },
      {
        "text": "¿Comes verduras o frutas todos los días?",
        "options": [
          {
            "label": "Sí",
            "points": 0
          },
          {
            "label": "No",
            "points": 1
          }
        ]
      },
      {
        "text": "¿Has tomado alguna vez medicamentos para la presión arterial alta de forma regular?",
        "options": [
          {
            "label": "No",
            "points": 0
          },
          {
            "label": "Sí",
            "points": 2
          }
        ]
      },
      {
        "text": "¿Te han detectado alguna vez niveles altos de glucosa en sangre (p. ej. en un control de salud o durante el embarazo)?",
        "options": [
          {
            "label": "No",
            "points": 0
          },
          {
            "label": "Sí",
            "points": 5
          }
        ]
      },
      {
        "text": "¿A algún miembro de tu familia directa o parientes cercanos se le ha diagnosticado diabetes?",
        "options": [
          {
            "label": "No",
            "points": 0
          },
          {
            "label": "Sí: abuelo/a, tía, tío o primo/a hermano/a",
            "points": 3
          },
          {
            "label": "Sí: padre, madre, hermana, hermano o hijo/a",
            "points": 5
          }
        ]
      }
    ]
  }
};
