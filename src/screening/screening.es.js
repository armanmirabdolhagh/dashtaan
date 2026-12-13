// Spanish screening module (Español)
// 16 validated clinical instruments, 144 questions and result interpretations

export const SCREENING_CARDS = {
  "phq9": {
    "title": "Detección de depresión (PHQ-9)",
    "desc": "9 preguntas breves para evaluar el estado de ánimo y la anhedonia durante las últimas 2 semanas."
  },
  "gad7": {
    "title": "Detección de ansiedad (GAD-7)",
    "desc": "7 preguntas breves para evaluar la preocupación generalizada y la tensión somática."
  },
  "iof": {
    "title": "Riesgo de osteoporosis (IOF)",
    "desc": "18 preguntas de sí/no de la Fundación Internacional de Osteoporosis."
  },
  "cvd": {
    "title": "Lista de factores de riesgo cardiovascular",
    "desc": "Evaluación de la presión arterial, tabaquismo, diabetes y antecedentes familiares."
  },
  "perinatal": {
    "title": "Salud mental posparto",
    "desc": "Evaluación posparto combinada de depresión (Whooley) y ansiedad (GAD-2)."
  },
  "thyroid": {
    "title": "Lista de control de síntomas tiroideos",
    "desc": "Reconocimiento de patrones clínicos de síntomas de hipotiroidismo vs. hipertiroidismo."
  },
  "breast": {
    "title": "Señales de alerta en las mamas",
    "desc": "Lista de señales de alerta en las mamas que requieren revisión médica presencial."
  },
  "uterine": {
    "title": "Salud uterina y riesgo de sangrado",
    "desc": "Patrones de sangrado anormal y factores de riesgo para cáncer de endometrio."
  },
  "cervical": {
    "title": "Guía de tiempos para Papanicolaou y VPH",
    "desc": "Determinación de intervalos de cribado según la edad, antecedentes y guías clínicas."
  },
  "findrisc": {
    "title": "Riesgo de diabetes tipo 2 (FINDRISC)",
    "desc": "Puntuación validada no invasiva del riesgo de desarrollar diabetes tipo 2 a 10 años."
  },
  "padfinder": {
    "title": "Buscador y guía de toallas sanitarias",
    "desc": "6 preguntas para evaluar el flujo, la sensibilidad de la piel y el corte de la ropa interior."
  },
  "psst": {
    "title": "Síntomas premenstruales (PSST)",
    "desc": "19 preguntas para evaluar SPM moderado/grave y Trastorno Disfórico Premenstrual."
  },
  "hmb": {
    "title": "Sangrado menstrual abundante (HMB)",
    "desc": "6 preguntas clínicas para evaluar el flujo excesivo y el riesgo de anemia."
  },
  "mrs": {
    "title": "Escala de valoración de la menopausia (MRS)",
    "desc": "11 ítems que evalúan la transición somática, psicológica y urogenital."
  },
  "endo": {
    "title": "Dolor pélvico y endometriosis (4D)",
    "desc": "6 preguntas para el triaje del dolor cíclico crónico, dispareunia y disquecia."
  },
  "isi": {
    "title": "Índice de severidad del insomnio (ISI)",
    "desc": "7 preguntas para evaluar el inicio y mantenimiento del sueño y el deterioro diurno."
  },
  "threeiq": {
    "title": "Triaje de incontinencia urinaria (3IQ)",
    "desc": "3 preguntas para diferenciar la incontinencia de esfuerzo, de urgencia y mixta."
  }
};

export const YESNO_SCALE = [
  "Sí",
  "No"
];

export const SELF_HARM_NOTE = "Si tienes pensamientos de hacerte daño o sientes que estarías mejor muerta, por favor toma estos sentimientos con seriedad. Esto no es un signo de debilidad: comunícate de inmediato con un médico, psicólogo o un profesional de la salud de confianza. Pedir ayuda es un paso esencial y no estás sola.";

export const LIKERT4_RESULT = {
  "aboveCutoff": "Esta puntuación indica síntomas significativos que ameritan una consulta con un médico, psicólogo o profesional de la salud.",
  "belowCutoff": "Tu puntuación se encuentra en el rango bajo. No obstante, si te sientes angustiada o abrumada, siempre es recomendable consultar con un profesional de la salud."
};

export const YESNO_RESULT = {
  "iof": {
    "shape": "anyYes",
    "emptyMsg": "No reportaste factores de riesgo clínicos importantes para osteoporosis. Continúa cuidando tu salud ósea mediante una nutrición equilibrada y ejercicios de fortalecimiento.",
    "flaggedMsg": "Según las guías de la IOF, responder \"Sí\" no significa que tengas osteoporosis: señala factores de riesgo clínicos que vale la pena comentar con tu médico para determinar si es conveniente realizar una densitometría ósea (DEXA)."
  },
  "breast": {
    "shape": "anyYes",
    "overrideNote": "Si presentas alguna de estas señales de alerta, sin importar cuántas sean, programa pronto una revisión física presencial con un médico. La mayoría de los cambios en las mamas son benignos, pero requieren una evaluación clínica oportuna.",
    "emptyBandLabel": "Sin señales de alerta reportadas",
    "emptyMsg": "No se reportaron señales inmediatas de alerta. Continúa con tu autoexploración mamaria mensual habitual, preferiblemente entre 3 y 5 días después de que finalice tu menstruación."
  },
  "cvd": {
    "shape": "countBands",
    "bands": [
      {
        "max": 1,
        "cls": "low",
        "msg": "Tu perfil actual indica factores de riesgo mínimos. Sigue siendo recomendable realizar controles periódicos de rutina de la presión arterial y el perfil lipídico."
      },
      {
        "max": 3,
        "cls": "moderate",
        "msg": "Presentas varios factores de riesgo. Es aconsejable que un médico revise formalmente tu presión arterial, perfil lipídico y glucosa en sangre."
      },
      {
        "max": 99,
        "cls": "high",
        "msg": "Se identificaron múltiples factores de riesgo cardiovascular. Programa una cita con tu profesional de la salud para una evaluación cardiovascular integral."
      }
    ],
    "extra": ""
  }
};

export const PER_TOOL_RESULT = {
  "thyroid": {
    "hypoLabel": "Síntomas de hipotiroidismo,",
    "hyperLabel": "Síntomas de hipertiroidismo",
    "hypoMsg": "El patrón de tus síntomas coincide predominantemente con una tiroides hipoactiva (hipotiroidismo). Se recomienda consultar con tu médico sobre un análisis de sangre sencillo de TSH.",
    "hyperMsg": "El patrón de tus síntomas coincide predominantemente con una tiroides hiperactiva (hipertiroidismo). Se recomienda consultar con tu médico para evaluar la TSH y las hormonas tiroideas.",
    "noneMsg": "No se identificó un patrón definido de síntomas tiroideos. Si los síntomas persisten, un análisis de sangre rutinario de TSH puede descartar desequilibrios tiroideos subclínicos."
  },
  "uterine": {
    "menoOverride": "Cualquier sangrado o manchado vaginal después de la menopausia (12 meses o más sin menstruación) debe ser evaluado siempre de forma inmediata por un ginecólogo. Por favor, no demores la consulta médica.",
    "intermenstrualNote": "Un manchado intermenstrual ocasional durante la ovulación puede ser fisiológico. Sin embargo, si el sangrado entre periodos es recurrente, abundante o se acompaña de dolor pélvico, programa un examen ginecológico clínico.",
    "riskMsg": "Menciona estos factores de riesgo a tu ginecólogo durante tu próximo control de rutina.",
    "riskLabel": "Factores de riesgo clínicos",
    "emptyLabel": "Sin sangrado anormal ni factores de riesgo mayores",
    "emptyMsg": "No se reportaron sangrados anormales ni factores de riesgo clínicos mayores."
  },
  "endo": {
    "branches": [
      {
        "cls": "high",
        "title": "Alta sospecha clínica de endometriosis / adenomiosis",
        "lead": "El dolor menstrual severo que no responde a los AINE habituales, combinado con dolor pélvico fuera del periodo (dispareunia, defecación dolorosa o dolor al orinar), es un fuerte indicador clínico de endometriosis. El diagnóstico suele retrasarse varios años (los estudios describen promedios de unos 4 a 12 años); una evaluación especializada previene sufrimientos innecesarios.",
        "steps": [
          "Consulta con especialista en endometriosis: Busca atención con un ginecólogo especialista en cirugía ginecológica mínimamente invasiva (MIGS) o endometriosis.",
          "Mapeo pélvico especializado: La ecografía abdominal estándar suele pasar por alto las lesiones profundas infiltrantes. Solicita una ecografía transvaginal especializada para endometriosis o una resonancia magnética pélvica con protocolo de endometriosis.",
          "Manejo médico: Conversa sobre terapia con progestágenos o anticonceptivos orales combinados continuos para controlar el dolor (estos tratamientos alivian los síntomas, pero no se ha demostrado que detengan la progresión de la enfermedad), en combinación con fisioterapia especializada del suelo pélvico."
        ]
      },
      {
        "cls": "moderate",
        "title": "Señales de alerta de dolor pélvico presentes",
        "lead": "Reportaste síntomas característicos de dolor pélvico crónico. Aunque no son definitivos de endometriosis, el dolor pélvico crónico amerita una valoración clínica.",
        "steps": [
          "Diario del dolor: Registra en tu calendario de Dashtaan el momento y la intensidad del dolor en relación con las fases de tu ciclo.",
          "Revisión clínica: Consulta con tu ginecólogo sobre el uso proactivo de AINE (iniciando naproxeno 24 a 48 horas antes del inicio del sangrado) y una evaluación mediante ecografía pélvica."
        ]
      },
      {
        "cls": "low",
        "title": "Sin señales de alerta mayores de dolor pélvico",
        "lead": "Tus respuestas no muestran los patrones clínicos típicos de dolor pélvico crónico o endometriosis.",
        "steps": [
          "Seguimiento habitual: Vuelve a evaluar si en ciclos futuros presentas dolor menstrual que limite tus actividades."
        ]
      }
    ],
    "flaggedHeading": "Síntomas de dolor reportados:",
    "stepsHeading": "Próximos pasos recomendados:"
  },
  "hmb": {
    "branches": [
      {
        "cls": "high",
        "title": "Patrón de sangrado menstrual abundante + riesgo elevado de anemia",
        "lead": "Tus respuestas indican una pérdida de sangre superior a los parámetros biológicos normales, lo que probablemente agota las reservas corporales de hierro. El sangrado abundante tiene tratamiento médico y no debe normalizarse ni sobrellevarse en silencio.",
        "steps": [
          "Análisis de laboratorio esenciales: Solicita una biometría hemática completa (hemograma) y una prueba de ferritina sérica para evaluar la deficiencia de hierro.",
          "Ecografía pélvica: Ecografía pélvica para evaluar causas estructurales (miomas uterinos, pólipos o adenomiosis).",
          "Revisión del tratamiento: Consulta las opciones de manejo médico (ácido tranexámico, AINE durante la menstruación o un DIU hormonal).",
        "Antecedentes de sangrado: si tus reglas son abundantes desde la primera, o has sangrado mucho tras una extracción dental, una cirugía o un parto, te salen moretones con facilidad o tienes sangrados de nariz largos, o un familiar tiene un trastorno de la coagulación, pregunta si hace falta una prueba de coagulación."
        ]
      },
      {
        "cls": "moderate",
        "title": "Sospecha de menorragia / flujo abundante",
        "lead": "El volumen o la duración de tu sangrado superan los promedios habituales y ameritan una revisión en tu próxima consulta ginecológica.",
        "steps": [
          "Pruebas de laboratorio: Revisa tus niveles de ferritina y hemoglobina para prevenir una deficiencia crónica de hierro.",
          "Diario menstrual: Registra el número de toallas o tampones completamente empapados por ciclo para contar con datos clínicos precisos.",
        "Antecedentes de sangrado: si tus reglas son abundantes desde la primera, o has sangrado mucho tras una extracción dental, una cirugía o un parto, te salen moretones con facilidad o tienes sangrados de nariz largos, o un familiar tiene un trastorno de la coagulación, pregunta si hace falta una prueba de coagulación."
        ]
      },
      {
        "cls": "low",
        "title": "Volumen de sangrado dentro del rango normal",
        "lead": "Tu patrón de sangrado no indica una pérdida excesiva de sangre ni un riesgo elevado de anemia.",
        "steps": [
          "Cuidado habitual: Mantén una ingesta adecuada de hierro y vitamina C en tu alimentación."
        ]
      }
    ],
    "flaggedHeading": "Síntomas reportados:",
    "stepsHeading": "Próximos pasos recomendados:"
  },
  "isi": {
    "branches": [
      {
        "cls": "low",
        "title": "Sin insomnio clínicamente significativo",
        "lead": "Tu calidad de sueño y el tiempo necesario para quedarte dormida se encuentran dentro del rango saludable normal.",
        "steps": [
          "Mantener la higiene del sueño: Conserva horarios regulares para acostarte y levantarte, tanto entre semana como los fines de semana.",
          "Ambiente oscuro y fresco: Procura que tu habitación permanezca oscura para optimizar la síntesis de melatonina."
        ]
      },
      {
        "cls": "mild",
        "title": "Insomnio subclínico / leve",
        "lead": "Presentas alteraciones leves del sueño. Ajustes tempranos en la higiene del sueño pueden evitar que evolucione a un insomnio crónico.",
        "steps": [
          "Límite de cafeína: Evita la cafeína (café, bebidas energéticas, chocolate negro) después de las 2:00 PM.",
          "Regla de los 20 minutos: Si pasas más de 20 minutos despierta en la cama, sal de la habitación y lee con luz tenue hasta sentir sueño.",
          "Control de la luz azul: Apaga pantallas y dispositivos móviles al menos 1 hora antes de dormir."
        ]
      },
      {
        "cls": "moderate",
        "title": "Insomnio clínico moderado",
        "lead": "La mala calidad del sueño está afectando de forma evidente tu energía, concentración y estado de ánimo durante el día. Se recomienda una valoración clínica.",
        "steps": [
          "Evaluar vínculos endocrinos: En las mujeres, el insomnio a menudo se relaciona con la caída de progesterona en la fase lútea tardía, sofocos vasomotores de la menopausia o ansiedad. Considera responder los cuestionarios GAD-7 o MRS.",
          "Terapia cognitivo-conductual para el insomnio (TCC-I): El estándar de oro clínico para restablecer la arquitectura del sueño sin generar dependencia farmacológica.",
          "Evaluación médica: Consulta con tu médico la conveniencia de medir ferritina, magnesio y descartar apnea del sueño."
        ]
      },
      {
        "cls": "high",
        "title": "Insomnio clínico grave",
        "lead": "La alteración severa del sueño genera una sobrecarga importante sobre tu salud física y mental, por lo que requiere seguimiento médico directo.",
        "steps": [
          "Consulta con especialista: Agenda una evaluación con un médico especialista en sueño o un psiquiatra.",
          "Evitar la automedicación: El uso no supervisado de sedantes de venta libre altera la arquitectura del sueño profundo y de la fase REM, impidiendo un descanso reparador.",
          "Control de estímulos: Escribe tus preocupaciones antes de acostarte para reducir la rumiación cognitiva nocturna."
        ]
      }
    ],
    "flaggedHeading": "",
    "stepsHeading": "Próximos pasos recomendados:"
  },
  "psst": {
    "branches": [
      {
        "cls": "high",
        "title": "Patrón compatible con Trastorno Disfórico Premenstrual (TDPM)",
        "lead": "Los síntomas reportados son severos y provocan un deterioro funcional significativo en la fase lútea premenstrual. El TDPM es una condición neurobiológica reconocida que responde favorablemente a tratamientos médicos específicos.",
        "steps": [
          "Registro diario: Rellena el formulario diario DRSP en Dashtaan durante al menos 2 ciclos seguidos. El diagnóstico de TDPM necesita registros diarios y prospectivos, y Dashtaan resume a partir de ellos el patrón premenstrual para tu médico.",
          "Consulta con especialista: Comenta estos hallazgos con un ginecólogo o psiquiatra. Los tratamientos de primera línea incluyen ISRS (a diario o solo en la segunda mitad del ciclo) o supresión hormonal dirigida.",
          "Intervenciones en el estilo de vida: Reduce el consumo de cafeína, azúcares refinados y sodio durante la semana previa al periodo, junto con magnesio y vitamina B6 bajo supervisión clínica (no más de 100 mg de vitamina B6 al día; las dosis altas prolongadas pueden dañar los nervios)."
        ]
      },
      {
        "cls": "moderate",
        "title": "Síndrome Premenstrual (SPM) de moderado a grave",
        "lead": "Tus síntomas anímicos y físicos durante la fase premenstrual son notorios e interfieren visiblemente con tus actividades cotidianas.",
        "steps": [
          "Ajustes nutricionales: Prioriza carbohidratos complejos para estabilizar los niveles de glucosa en sangre durante la fase lútea.",
          "Suplementación: Ensayos clínicos respaldan el uso diario de calcio (1000–1200 mg) y vitamina B6 (no más de 100 mg al día) para reducir la intensidad de los síntomas físicos y anímicos del SPM.",
          "Revisión clínica: Si los síntomas empeoran o afectan tu desempeño laboral, consulta a tu ginecólogo."
        ]
      },
      {
        "cls": "low",
        "title": "Síntomas premenstruales leves o sin relevancia clínica",
        "lead": "Tus cambios premenstruales se encuentran dentro del rango fisiológico habitual, sin causar alteraciones mayores.",
        "steps": [
          "Autocuidado habitual: Da prioridad al sueño regular, la hidratación y el ejercicio moderado durante la fase lútea tardía."
        ]
      }
    ],
    "flaggedHeading": "",
    "stepsHeading": "Próximos pasos recomendados:"
  },
  "cervical": {
    "chain": [
      {
        "cls": "low",
        "msg": "Al haber tenido una histerectomía total con extirpación del cuello uterino por causas benignas, por lo general ya no se requiere el cribado cervical de rutina. Consulta con tu médico ante cualquier síntoma en el futuro."
      },
      {
        "cls": null,
        "msg": "El cribado de cáncer de cuello uterino suele estar indicado únicamente para personas con antecedentes de relaciones sexuales. Inicia el cribado una vez comiences tu vida sexual o según las pautas clínicas."
      },
      {
        "cls": "low",
        "msg": "El cribado cervical rutinario generalmente se pospone hasta las 6 a 12 semanas posteriores al parto, a menos que tu obstetra indique lo contrario."
      },
      {
        "cls": null,
        "msg": "No se recomienda el cribado antes de los 21 años, independientemente de los antecedentes sexuales."
      },
      {
        "cls": null,
        "msg": "Las personas con afecciones que debilitan el sistema inmunitario requieren un cribado cervical más temprano y frecuente. Consulta con tu médico para establecer un protocolo individualizado."
      },
      {
        "cls": null,
        "msg": "Continúa con el cribado habitual hasta los 65 años. A partir de los 65, si tus pruebas anteriores han sido normales (por ejemplo, tres citologías negativas seguidas), normalmente se puede dejar el cribado; decídelo con tu médico."
      },
      {
        "cls": null,
        "msg": "Las pautas clínicas estándar recomiendan citología (Papanicolaou) cada 3 años para personas de entre 21 y 29 años."
      },
      {
        "cls": null,
        "msg": "Según tu edad y el intervalo desde tu última prueba, es probable que te corresponda una prueba de Papanicolaou o un cotest con VPH. Programa una cita con tu profesional de la salud."
      },
      {
        "cls": null,
        "msg": "Tu cribado de cuello uterino parece estar al día. Confirma con tu médico la fecha de tu próximo control recomendado."
      }
    ],
    "bandLabel": "No se requiere prueba inmediata"
  }
};

export const SCREENING_TOOLS = {
  "psst": {
    "eyebrow": "Síndrome premenstrual y TDPM",
    "title": "Cuestionario de Detección de Síntomas Premenstruales (PSST)",
    "lead": "¿Experimentas estos síntomas en los días previos a tu periodo (fase lútea) y desaparecen poco después de comenzar el sangrado? Evalúa su intensidad durante tus ciclos recientes.",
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
    "lead": "Un sangrado menstrual que interrumpe tu vida cotidiana o causa fatiga profunda no es normal. Estas 6 preguntas (basadas en guías clínicas de ACOG y CDC) evalúan si tu pérdida de sangre amerita una valoración médica.",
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
      "Durante tus días de mayor flujo, ¿necesitas cambiarte la toalla o el tampón cada 1 a 2 horas porque está completamente empapado?",
      "¿Utilizas doble protección (p. ej., tampón y toalla al mismo tiempo) o te despiertas por la noche para cambiarte de protección y evitar manchas?",
      "¿Expulsas coágulos de sangre grandes (mayores de 2,5 cm o del tamaño de una moneda)?",
      "¿Tu sangrado menstrual dura habitualmente más de 7 días?",
      "¿Te impide la menstruación trabajar, hacer ejercicio o llevar a cabo tus actividades sociales habituales?",
      "¿Sientes fatiga profunda, mareos, debilidad física, palidez o dificultad para respirar con un esfuerzo leve durante o después de tu periodo?"
    ]
  },
  "iof": {
    "eyebrow": "Evaluación del riesgo de osteoporosis",
    "title": "Test de Riesgo de Osteoporosis en Un Minuto (IOF)",
    "lead": "18 preguntas de sí/no desarrolladas por la Fundación Internacional de Osteoporosis (IOF). Responder \"sí\" no significa que tengas osteoporosis, pero resalta factores de riesgo clínicamente relevantes.",
    "type": "yesno",
    "questions": [
      "¿A alguno de tus padres le diagnosticaron osteoporosis o se fracturó un hueso tras una caída leve (desde su propia altura o menos)?",
      "¿Alguno de tus padres tenía «joroba de viuda» (curvatura pronunciada de la columna vertebral)?",
      "¿Tienes 40 años de edad o más?",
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
      "¿Pasa menos de 10 minutos al día al aire libre sin tomar suplementos de vitamina D?"
    ]
  },
  "cvd": {
    "eyebrow": "Evaluación del riesgo cardiovascular",
    "title": "Lista de Factores de Riesgo Cardiovascular",
    "lead": "Basada en los principales indicadores clínicos de riesgo establecidos por las guías de la OMS. Esta herramienta ofrece un resumen cualitativo de factores de riesgo para comentar con tu médico.",
    "type": "yesno",
    "questions": [
      "¿Tienes 40 años de edad o más?",
      "Si te has medido la presión arterial, ¿tu presión sistólica ha superado los 140 mmHg?",
      "¿Fumas actualmente o dejaste de fumar hace menos de un año?",
      "¿Tienes diabetes o te ha indicado un médico que tus niveles de azúcar en sangre están elevados?",
      "¿Algún progenitor o hermano/a tuvo una enfermedad cardíaca prematura o un accidente cerebrovascular (antes de los 55 años en hombres o antes de los 65 en mujeres)?",
      "¿Tienes sobrepeso u obesidad?",
      "¿Realizas menos de 30 minutos de actividad física al día?",
      "¿Tu menopausia ocurrió de manera prematura (antes de los 45 años) o te han extirpado quirúrgicamente los ovarios?"
    ]
  },
  "perinatal": {
    "eyebrow": "Detección de salud mental posparto",
    "title": "Depresión y Ansiedad Posparto (Whooley + GAD-2)",
    "lead": "Herramienta de cribado combinada que evalúa síntomas depresivos posparto (preguntas de Whooley) y ansiedad (GAD-2), según lo recomendado por las guías clínicas británicas NICE.",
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
    "lead": "Identifica si los síntomas que reportas coinciden predominantemente con patrones clínicos de hipotiroidismo o hipertiroidismo para orientar la conversación sobre pruebas de laboratorio con tu médico.",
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
        "text": "¿Experimentas fatiga persistente e inexplicable o baja energía?",
        "group": "hypo"
      },
      {
        "text": "¿Has aumentado de peso sin cambios en tu dieta o actividad física?",
        "group": "hypo"
      },
      {
        "text": "¿Sientes frío más fácilmente que las personas a tu alrededor?",
        "group": "hypo"
      },
      {
        "text": "¿Tienes la piel inusualmente seca o mayor caída del cabello?",
        "group": "hypo"
      },
      {
        "text": "¿Padeces de estreñimiento persistente?",
        "group": "hypo"
      },
      {
        "text": "¿Tus periodos menstruales se han vuelto más abundantes o irregulares?",
        "group": "hypo"
      },
      {
        "text": "¿Experimentas desánimo, lentitud mental o sensación de niebla en la memoria?",
        "group": "hypo"
      },
      {
        "text": "¿Notas tu voz claramente ronca o tienes hinchazón en la parte frontal del cuello?",
        "group": "hypo"
      },
      {
        "text": "¿Has perdido peso de forma inesperada y sin hacer dieta?",
        "group": "hyper"
      },
      {
        "text": "¿Sientes palpitaciones cardíacas o un pulso acelerado en reposo?",
        "group": "hyper"
      },
      {
        "text": "¿Experimentas temblor en las manos o debilidad/temblor muscular?",
        "group": "hyper"
      },
      {
        "text": "¿Te sientes inusualmente nerviosa, irritable o ansiosa?",
        "group": "hyper"
      },
      {
        "text": "¿Tienes intolerancia al calor o sudas en exceso?",
        "group": "hyper"
      },
      {
        "text": "¿Tus periodos menstruales se han vuelto notablemente más ligeros o infrecuentes?",
        "group": "hyper"
      },
      {
        "text": "¿Padeces dificultad crónica para conciliar o mantener el sueño?",
        "group": "hyper"
      },
      {
        "text": "¿Tienes hinchazón visible en el cuello u ojos saltones / prominentes?",
        "group": "hyper"
      }
    ]
  },
  "breast": {
    "eyebrow": "Señales de alerta en las mamas",
    "title": "Lista de Control de Señales de Alerta en las Mamas",
    "lead": "Evalúa cambios clínicos específicos en las mamas que requieren una revisión física presencial y oportuna por parte de un médico.",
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
    "eyebrow": "Salud uterina y riesgo de sangrado",
    "title": "Lista de Control de Sangrado Uterino Anormal y Factores de Riesgo",
    "lead": "Diferencia el sangrado posmenopáusico del sangrado intermenstrual y evalúa factores de riesgo clínicos para el endometrio.",
    "type": "yesno",
    "questions": [
      {
        "text": "En caso de posmenopausia (12+ meses sin menstruación): ¿Has presentado algún sangrado o manchado, aunque hayan sido solo unas pocas gotas?",
        "group": "override_menopause"
      },
      {
        "text": "En caso de premenopausia: ¿Has presentado sangrado o manchado recurrente entre tus periodos menstruales regulares?",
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
    "lead": "Determina el intervalo de cribado recomendado según tu edad, antecedentes sexuales, embarazo, histerectomía y guías internacionales.",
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
        "text": "¿Te han realizado una histerectomía total (extirpación completa del cuello uterino) por una condición no cancerosa?",
        "options": [
          "Sí",
          "No"
        ]
      },
      {
        "text": "¿Estás embarazada actualmente?",
        "options": [
          "Sí",
          "No"
        ]
      },
      {
        "text": "¿Cuándo fue tu prueba de Papanicolaou o de VPH más reciente?",
        "options": [
          "Nunca me he realizado una",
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
    "eyebrow": "Triaje de dolor pélvico crónico",
    "title": "Triaje de Dolor Pélvico y Endometriosis (4D)",
    "lead": "«El dolor menstrual severo no es normal». Estas 6 preguntas clasifican las cuatro presentaciones clásicas de dolor (las 4D: Dismenorrea, Dispareunia, Disquecia y Disuria) para determinar si se amerita una valoración especializada.",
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
      "¿Tu dolor menstrual es tan intenso que los analgésicos habituales no logran calmarlo, obligándote a faltar al trabajo, la escuela o tus actividades cotidianas?",
      "¿Sientes un dolor punzante o profundo en la pelvis o la parte baja del abdomen durante o después de las relaciones sexuales?",
      "Durante tu periodo, ¿sientes dolor intenso, punzadas en el recto o dolor al defecar?",
      "Durante tu periodo, ¿sientes ardor, espasmos en la vejiga o presión pélvica al orinar (con análisis de infección urinaria negativos)?",
      "Fuera de tu periodo, ¿sientes dolor pélvico crónico, dolor en la ingle o pesadez en el bajo vientre que haya durado más de 6 meses?",
      "¿Experimentas hinchazón abdominal súbita y severa durante tu periodo («panza de endo» / «Endo Belly»), náuseas o diarrea/estreñimiento cíclicos?"
    ]
  },
  "isi": {
    "eyebrow": "Evaluación de la calidad del sueño",
    "title": "Índice de Severidad del Insomnio (ISI)",
    "lead": "Evalúa tus patrones de sueño durante las últimas 2 semanas. Los cambios hormonales, el estrés y la higiene del sueño influyen directamente en estas puntuaciones.",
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
    "lead": "Las pérdidas involuntarias de orina son frecuentes, altamente tratables y no son algo con lo que tengas que resignarte a vivir. Estas 3 preguntas diferencian el tipo clínico de incontinencia.",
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
    "lead": "La escala validada finlandesa de riesgo de diabetes estima de manera no invasiva tu probabilidad a 10 años de desarrollar diabetes tipo 2.",
    "type": "weighted",
    "max": 26,
    "bands": [
      {
        "max": 6,
        "label": "Bajo",
        "cls": "low",
        "msg": "Tu riesgo estimado a 10 años es bajo (1 de cada 100). Mantén un estilo de vida saludable."
      },
      {
        "max": 11,
        "label": "Ligeramente elevado",
        "cls": "mild",
        "msg": "Tu riesgo está ligeramente elevado (1 de cada 25). Vale la pena revisar periódicamente tu glucosa en ayunas."
      },
      {
        "max": 14,
        "label": "Moderado",
        "cls": "moderate",
        "msg": "Tu riesgo es moderado (1 de cada 6). Te recomendamos comentar con tu médico un control de glucosa en ayunas o de hemoglobina glucosilada (HbA1c)."
      },
      {
        "max": 20,
        "label": "Alto",
        "cls": "high",
        "msg": "Tu riesgo es alto (1 de cada 3). Por favor consulta a tu médico para una prueba formal de glucosa y orientación preventiva sobre tu estilo de vida."
      },
      {
        "max": 26,
        "label": "Muy alto",
        "cls": "high",
        "msg": "Tu riesgo es muy alto (1 de cada 2). Programa oportunamente pruebas diagnósticas (glucosa en ayunas o HbA1c) con tu profesional de la salud."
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
