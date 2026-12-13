// Breast self-check guide — Spanish (added 2026-09-26). Rendered by tabs/BreastCheckPage.jsx.
//
// A DOCUMENT, not UI labels: it lives in its own per-locale module (the Wiki's pattern) rather than
// in t() keys, and rather than in content.<locale>.js, because sw.js imports every content module
// statically and a guide the service worker never renders has no business in it. The page imports
// only the locale she reads, when she opens it.
//
// Self-reviewed 2026-09-26 against NHS, Memorial Sloan Kettering and Iran's national early-detection
// programme (see the clinical-copy review list). NOT YET REVIEWED by a clinician or a native speaker.
// the clinical-copy review list lists it with the constraints a reviewer must keep. Every locale must keep the same shape as breastGuide.fa.js
// (test/breast-check.test.js).
export const BREAST_GUIDE = {
  "title": "Autoexploración mamaria",
  "intro": "No se trata de que encuentres un cáncer tú misma, sino de que conozcas tus pechos —cómo se ven y cómo se sienten normalmente bajo tu mano— para que, si algo cambia, lo notes pronto y consultes pronto. Una vez al mes y unos cinco minutos bastan.",
  "when": {
    "title": "¿Cuándo?",
    "cycle": "El mejor momento es entre 3 y 5 días después de que termine la regla. Entonces los pechos están menos hinchados y sensibles, y los cambios se notan mejor.",
    "noCycle": "Si no tienes reglas —por embarazo, lactancia, menopausia o un anticonceptivo que las suprime—, elige un día fijo de cada mes, por ejemplo el día 1."
  },
  "steps": [
    {
      "title": "Mira",
      "text": "Frente a un espejo, mira la parte superior de tu cuerpo de tres maneras: con los brazos a los lados, con las manos en la cintura (aprieta un poco para tensar los músculos del pecho) y con los brazos levantados sobre la cabeza. Busca un cambio de forma o tamaño, piel hundida o arrugada, enrojecimiento u oscurecimiento de la piel, un pezón con descamación o costras, o un pezón que se haya retraído hace poco. Es normal que los dos pechos no sean exactamente iguales."
    },
    {
      "title": "Palpa",
      "text": "Túmbate con una almohada pequeña bajo el hombro de ese lado y pon ese brazo detrás de la cabeza. Con las yemas planas de los tres dedos centrales de la otra mano —no con la punta— haz pequeños círculos del tamaño de una moneda. Palpa cada punto con tres presiones: suave para justo debajo de la piel, media y firme para el tejido profundo cerca de las costillas. Recorre toda la zona: desde la clavícula hasta la línea del sujetador, y desde la axila hasta el centro del pecho. Empieza en la axila y avanza en franjas de arriba abajo para no dejarte ningún punto."
    },
    {
      "title": "Axila y pezón",
      "text": "Palpa la axila con los mismos círculos con el brazo solo un poco levantado: levantarlo del todo tensa el tejido y lo hace más difícil de notar. No olvides la zona por encima de la clavícula; el tejido mamario llega hasta la axila. El pezón solo tienes que mirarlo y palpar a su alrededor; no hace falta apretarlo. La secreción que solo sale al apretar no suele ser preocupante; la que sale sola (si no estás embarazada ni dando el pecho) sí es importante. Después repite todo en el otro lado."
    }
  ],
  "shower": "Si te resulta más fácil, también puedes palpar en la ducha con la mano enjabonada; los dedos se deslizan mejor sobre la piel mojada. Aun así, tumbada funciona mejor, porque el tejido se reparte de forma más uniforme.",
  "figures": {
    "poses": "Tres posiciones frente al espejo",
    "coverage": "Toda la zona, franja a franja: de la clavícula a debajo de la línea del sujetador, y de la axila al centro del pecho",
    "pressure": "Tres presiones en cada punto: suave, media, firme"
  },
  "labels": {
    "armsDown": "Brazos abajo",
    "handsOnHips": "Manos en la cintura",
    "armsUp": "Brazos arriba",
    "light": "Suave",
    "medium": "Media",
    "firm": "Firme",
    "collarbone": "Clavícula",
    "armpit": "Axila",
    "sternum": "Centro del pecho",
    "braLine": "Línea del sujetador"
  },
  "normal": {
    "title": "¿Qué es normal?",
    "points": [
      "El tejido mamario es de por sí algo irregular y granuloso, sobre todo hacia la axila.",
      "Un borde firme a lo largo de la parte inferior de cada pecho, que se nota en ambos lados.",
      "Pesadez, sensibilidad o bultitos en los días previos a la regla que desaparecen después.",
      "Un pecho un poco más grande o más bajo que el otro, si siempre ha sido así.",
      "El dolor o la sensibilidad en el pecho por sí solos, sobre todo antes de la regla, no suelen ser signo de cáncer; y la secreción lechosa durante el embarazo y la lactancia es normal."
    ],
    "rule": "Una regla sencilla: lo que se siente igual en ambos pechos, o va y viene con tu ciclo, suele ser normal. Lo que es nuevo y está en un solo lado merece revisarse."
  },
  "doctor": {
    "title": "Cuándo ir al médico",
    "points": [
      "Un bulto o endurecimiento nuevo en el pecho o la axila",
      "Un cambio nuevo en la forma o el tamaño de un pecho",
      "Piel hundida, arrugada o con aspecto de piel de naranja",
      "Enrojecimiento u oscurecimiento de la piel, erupción o descamación en la piel o el pezón que no se cura",
      "Un pezón que se ha retraído hace poco o ha cambiado de dirección",
      "Secreción espontánea del pezón (si no estás embarazada ni dando el pecho), sobre todo si tiene sangre o sale de un solo lado",
      "Hinchazón o un bulto en la axila o alrededor de la clavícula",
      "Dolor en un solo punto que no desaparece a medida que avanza el ciclo"
    ],
    "note": "La mayoría de estos cambios no son cáncer y muchos son benignos, pero solo una exploración puede asegurarlo. No esperes a que desaparezca; pide cita en los próximos días. Te puede examinar tu médico de cabecera, un ginecólogo, una unidad de mama o tu centro de salud, donde a menudo una matrona o enfermera hace la exploración mamaria y te deriva si hace falta.",
    "wait": "Si solo son bultitos en los días previos a la regla y no estás segura, vuelve a mirar entre 3 y 5 días después de que termine; si sigue ahí, pide cita. Un bulto nuevo y bien definido, o cualquier cambio en la piel o el pezón, no debe esperar."
  },
  "screening": {
    "title": "Esto no sustituye la exploración médica ni la mamografía",
    "text": "La autoexploración te ayuda a notar cambios antes, pero no encuentra bultos muy pequeños y, por sí sola, no ha demostrado evitar muertes por cáncer de mama. Así que hazte también exploraciones mamarias periódicas con un médico o matrona a partir de los 30 años aproximadamente, según recomiende tu sistema de salud, y mamografías normalmente a partir de los 40 años aproximadamente, según te indique tu médico. Si tu madre, hermana o hija ha tenido cáncer de mama o de ovario, habla antes con tu médico sobre un plan de cribado."
  },
  "pregnancy": {
    "title": "Embarazo y lactancia",
    "text": "Durante el embarazo y la lactancia los pechos se vuelven más grandes, firmes y con más bultitos, y es normal. Sigue mirando y palpando una vez al mes; si das el pecho, hazlo después de una toma, cuando está más vacío. Cuéntale a tu médico o matrona cualquier bulto que siga ahí después de una semana. Una zona roja, caliente y dolorosa, sobre todo con fiebre, debe verse ese mismo día o al siguiente."
  },
  "adolescent": {
    "title": "Si tus reglas empezaron hace poco",
    "text": "Los pechos siguen desarrollándose varios años después de la primera regla. Un bultito firme bajo el pezón, sensibilidad o que un pecho sea más grande que el otro es muy habitual en estos años. No necesitas buscar bultos cada mes: simplemente conoce tu cuerpo y, si algo te preocupa, habla con una persona adulta de confianza o con un médico."
  }
};
