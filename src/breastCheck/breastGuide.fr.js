// Breast self-check guide — French (added 2026-09-26). Rendered by tabs/BreastCheckPage.jsx.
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
  "title": "Autopalpation des seins",
  "intro": "Le but n'est pas de trouver un cancer vous-même, mais de connaître vos seins — leur aspect et leur toucher habituels — pour remarquer tôt un changement et consulter tôt. Une fois par mois et environ cinq minutes suffisent.",
  "when": {
    "title": "Quand ?",
    "cycle": "Le meilleur moment est 3 à 5 jours après la fin des règles. Les seins sont alors moins gonflés et moins sensibles, et les changements se sentent mieux.",
    "noCycle": "Si vous n'avez pas de règles — grossesse, allaitement, ménopause ou contraception qui les supprime — choisissez un jour fixe chaque mois, par exemple le 1er."
  },
  "steps": [
    {
      "title": "Regardez",
      "text": "Devant un miroir, regardez le haut de votre corps de trois façons : bras le long du corps, mains sur les hanches (appuyez un peu pour contracter les muscles de la poitrine), puis bras levés au-dessus de la tête. Cherchez un changement de forme ou de taille, une peau creusée ou plissée, une rougeur ou un assombrissement de la peau, un mamelon qui pèle ou forme des croûtes, ou un mamelon récemment rentré vers l'intérieur. Il est normal que les deux seins ne soient pas exactement identiques."
    },
    {
      "title": "Palpez",
      "text": "Allongez-vous avec un petit coussin sous l'épaule du même côté et placez ce bras derrière la tête. Avec la pulpe à plat des trois doigts du milieu de l'autre main — pas le bout des doigts — faites de petits cercles de la taille d'une pièce. Palpez chaque point avec trois pressions : légère pour juste sous la peau, moyenne, puis ferme pour les tissus profonds près des côtes. Couvrez toute la zone : de la clavicule jusqu'à la ligne du soutien-gorge, et de l'aisselle jusqu'au milieu de la poitrine. Commencez à l'aisselle et avancez par bandes verticales, pour ne rien oublier."
    },
    {
      "title": "Aisselle et mamelon",
      "text": "Palpez l'aisselle avec les mêmes cercles, le bras seulement un peu levé : le lever complètement tend les tissus et les rend plus difficiles à sentir. N'oubliez pas la zone au-dessus de la clavicule ; le tissu mammaire s'étend jusqu'à l'aisselle. Le mamelon, contentez-vous de le regarder et de palper autour ; inutile de le presser. Un écoulement qui n'apparaît qu'en pressant est rarement inquiétant ; un écoulement spontané (hors grossesse et allaitement), lui, compte. Recommencez ensuite de l'autre côté."
    }
  ],
  "shower": "Si c'est plus simple, vous pouvez aussi palper sous la douche, la main savonneuse : les doigts glissent mieux sur la peau mouillée. Allongée reste toutefois la meilleure position, car le tissu s'étale plus uniformément.",
  "figures": {
    "poses": "Trois positions devant le miroir",
    "coverage": "Toute la zone, bande par bande : de la clavicule à sous la ligne du soutien-gorge, et de l'aisselle au milieu de la poitrine",
    "pressure": "Trois pressions à chaque point : légère, moyenne, ferme"
  },
  "labels": {
    "armsDown": "Bras baissés",
    "handsOnHips": "Mains sur les hanches",
    "armsUp": "Bras levés",
    "light": "Légère",
    "medium": "Moyenne",
    "firm": "Ferme",
    "collarbone": "Clavicule",
    "armpit": "Aisselle",
    "sternum": "Sternum",
    "braLine": "Soutien-gorge"
  },
  "normal": {
    "title": "Qu'est-ce qui est normal ?",
    "points": [
      "Le tissu mammaire est naturellement un peu irrégulier et granuleux, surtout vers l'aisselle.",
      "Un rebord ferme le long du bas de chaque sein, présent des deux côtés.",
      "Lourdeur, sensibilité ou petites bosses dans les jours qui précèdent les règles, qui disparaissent ensuite.",
      "Un sein un peu plus gros ou plus bas que l'autre — s'il en a toujours été ainsi.",
      "Une douleur ou une sensibilité du sein seule, surtout avant les règles, n'est généralement pas un signe de cancer ; et un écoulement laiteux pendant la grossesse et l'allaitement est normal."
    ],
    "rule": "Une règle simple : ce qui est pareil dans les deux seins, ou qui va et vient avec votre cycle, est généralement normal. Ce qui est nouveau et d'un seul côté mérite d'être vérifié."
  },
  "doctor": {
    "title": "Quand consulter",
    "points": [
      "Une boule ou un épaississement nouveau dans le sein ou l'aisselle",
      "Un changement récent de forme ou de taille d'un sein",
      "Une peau creusée, plissée ou d'aspect « peau d'orange »",
      "Une rougeur ou un assombrissement de la peau, une éruption ou une desquamation de la peau ou du mamelon qui ne guérit pas",
      "Un mamelon récemment rentré ou qui a changé de direction",
      "Un écoulement spontané du mamelon (hors grossesse et allaitement), surtout s'il contient du sang ou vient d'un seul côté",
      "Un gonflement ou une boule dans l'aisselle ou autour de la clavicule",
      "Une douleur en un seul point qui ne disparaît pas au fil du cycle"
    ],
    "note": "La plupart de ces changements ne sont pas des cancers, et beaucoup sont bénins — mais seul un examen peut l'affirmer. N'attendez pas que cela passe : prenez rendez-vous dans les prochains jours. Un médecin généraliste, un gynécologue, un centre du sein ou votre centre de santé peut vous examiner — une sage-femme ou une infirmière y fait souvent l'examen des seins et vous oriente si besoin.",
    "wait": "Si ce ne sont que des petites bosses dans les jours avant les règles et que vous avez un doute, revérifiez 3 à 5 jours après la fin des règles ; si c'est toujours là, prenez rendez-vous. Une boule nouvelle et bien nette, ou tout changement de la peau ou du mamelon, ne doit pas attendre."
  },
  "screening": {
    "title": "Cela ne remplace ni l'examen médical ni la mammographie",
    "text": "L'autopalpation aide à repérer les changements plus tôt, mais elle ne détecte pas les très petites boules et, à elle seule, n'a pas montré qu'elle évitait des décès par cancer du sein. Faites donc aussi examiner régulièrement vos seins par un médecin ou une sage-femme à partir de 30 ans environ, selon les recommandations de votre pays, et faites des mammographies généralement à partir de 40 ans environ, selon l'avis de votre médecin. Si votre mère, votre sœur ou votre fille a eu un cancer du sein ou de l'ovaire, parlez plus tôt à votre médecin d'un programme de dépistage."
  },
  "pregnancy": {
    "title": "Grossesse et allaitement",
    "text": "Pendant la grossesse et l'allaitement, les seins deviennent plus gros, plus fermes et plus bosselés : c'est normal. Continuez à regarder et palper une fois par mois ; si vous allaitez, faites-le après une tétée, quand le sein est plus vide. Signalez à votre médecin ou sage-femme toute boule encore présente après une semaine. Une zone rouge, chaude et douloureuse, surtout avec de la fièvre, doit être examinée le jour même ou le lendemain."
  },
  "adolescent": {
    "title": "Si vos règles ont commencé récemment",
    "text": "Les seins continuent de se développer pendant plusieurs années après les premières règles. Une petite boule ferme sous le mamelon, une sensibilité ou un sein plus gros que l'autre sont très fréquents pendant ces années. Pas besoin de chercher des boules chaque mois : apprenez simplement à connaître votre corps et, si quelque chose vous inquiète, parlez-en à un adulte de confiance ou à un médecin."
  }
};
