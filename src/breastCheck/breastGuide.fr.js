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
  "intro": "Le but n’est pas de découvrir un cancer vous-même, mais de bien connaître vos seins, leur aspect et ce que l’on sent au toucher, pour remarquer vite un changement et consulter tôt. Une fois par mois, cinq minutes environ suffisent.",
  "when": {
    "title": "Quand ?",
    "cycle": "Le meilleur moment est 3 à 5 jours après la fin des règles : les seins sont moins gonflés et moins sensibles, et les changements se sentent mieux.",
    "noCycle": "Si vous n’avez pas de règles (grossesse, allaitement, ménopause ou contraception qui les supprime), choisissez un jour fixe chaque mois, par exemple le 1er."
  },
  "steps": [
    {
      "title": "Regardez",
      "text": "Devant un miroir, regardez votre poitrine dans trois positions : bras le long du corps, mains sur les hanches (appuyez un peu pour contracter les muscles de la poitrine), puis bras levés au-dessus de la tête. Cherchez un changement de forme ou de taille, une peau creusée ou plissée, une rougeur ou une peau plus foncée, un mamelon qui pèle ou forme des croûtes, ou un mamelon rentré depuis peu. Il est normal que les deux seins ne soient pas exactement identiques."
    },
    {
      "title": "Palpez",
      "text": "Allongez-vous avec un petit coussin sous l’épaule, du côté que vous examinez, et placez ce bras derrière la tête. Avec les trois doigts du milieu de l’autre main, bien à plat (la pulpe, pas le bout des doigts), faites de petits cercles de la taille d’une pièce. À chaque endroit, appuyez de trois façons : légèrement pour ce qui est juste sous la peau, un peu plus, puis fermement pour les tissus profonds près des côtes. Couvrez toute la zone : de la clavicule jusqu’à la ligne du soutien-gorge, et de l’aisselle jusqu’au milieu de la poitrine. Partez de l’aisselle et avancez par bandes verticales, pour ne rien oublier."
    },
    {
      "title": "Aisselle et mamelon",
      "text": "Palpez l’aisselle avec les mêmes cercles, le bras à peine levé : le lever complètement tend les tissus et on les sent moins bien. N’oubliez pas la zone au-dessus de la clavicule ; le tissu du sein s’étend jusqu’à l’aisselle. Pour le mamelon, contentez-vous de le regarder et de palper autour ; inutile de le presser. Un écoulement qui n’apparaît que lorsqu’on presse est rarement inquiétant ; un écoulement spontané (hors grossesse et allaitement), lui, compte. Recommencez ensuite de l’autre côté."
    }
  ],
  "shower": "Si c’est plus simple pour vous, faites-le aussi sous la douche, la main savonneuse : les doigts glissent mieux sur la peau mouillée. La position allongée reste toutefois la meilleure, car le sein s’étale plus uniformément.",
  "figures": {
    "poses": "Trois positions devant le miroir",
    "coverage": "Toute la zone, bande par bande : de la clavicule jusque sous la ligne du soutien-gorge, et de l’aisselle au milieu de la poitrine",
    "pressure": "Trois pressions à chaque endroit : légère, moyenne, ferme"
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
    "title": "Qu’est-ce qui est normal ?",
    "points": [
      "Un tissu un peu irrégulier et granuleux, surtout vers l’aisselle.",
      "Un rebord ferme en bas de chaque sein, présent des deux côtés.",
      "Des seins lourds, sensibles ou avec de petites bosses juste avant les règles, si cela disparaît ensuite.",
      "Un sein un peu plus gros ou plus bas que l’autre, s’il en a toujours été ainsi.",
      "Une douleur ou une sensibilité seule, surtout avant les règles, n’est généralement pas un signe de cancer ; et un écoulement laiteux pendant la grossesse et l’allaitement est normal."
    ],
    "rule": "Une règle simple : ce qui est pareil des deux côtés, ou qui va et vient avec votre cycle, est généralement normal. Ce qui est nouveau et d’un seul côté mérite d’être vérifié."
  },
  "doctor": {
    "title": "Quand consulter",
    "points": [
      "Une nouvelle boule ou une zone épaissie dans le sein ou l’aisselle",
      "Un changement récent de forme ou de taille d’un sein",
      "Une peau creusée, plissée ou d’aspect « peau d’orange »",
      "Une rougeur, une peau plus foncée, une éruption ou une peau qui pèle, sur le sein ou le mamelon, et qui ne guérit pas",
      "Un mamelon rentré depuis peu ou qui a changé de direction",
      "Un écoulement spontané du mamelon (hors grossesse et allaitement), surtout s’il contient du sang ou vient d’un seul côté",
      "Un gonflement ou une boule dans l’aisselle ou autour de la clavicule",
      "Une douleur à un endroit précis qui ne disparaît pas au fil du cycle"
    ],
    "note": "La plupart de ces changements ne sont pas des cancers, et beaucoup sont bénins, mais seul un examen peut le confirmer. N’attendez pas que cela passe : prenez rendez-vous dans les prochains jours. Un médecin généraliste, un gynécologue, un centre du sein ou votre centre de santé peut vous examiner ; une sage-femme ou une infirmière y fait souvent l’examen des seins et vous oriente si besoin.",
    "wait": "S’il s’agit seulement de petites bosses juste avant les règles et que vous avez un doute, vérifiez de nouveau 3 à 5 jours après la fin des règles ; si elles sont toujours là, prenez rendez-vous. Une nouvelle boule bien nette, ou tout changement de la peau ou du mamelon, ne doit pas attendre."
  },
  "screening": {
    "title": "Un complément, pas un remplacement de l’examen médical ou de la mammographie",
    "text": "L’autopalpation aide à repérer un changement plus tôt, mais elle ne détecte pas les très petites boules et, à elle seule, il n’est pas démontré qu’elle évite des décès par cancer du sein. En France, il est donc recommandé de faire examiner vos seins chaque année par un médecin ou une sage-femme dès 25 ans et, de 50 à 74 ans, de faire une mammographie tous les 2 ans. Si votre mère, votre sœur ou votre fille a eu un cancer du sein ou de l’ovaire, parlez-en tôt à votre médecin : votre suivi peut commencer avant 50 ans et être différent. Dans un autre pays, les âges peuvent varier."
  },
  "pregnancy": {
    "title": "Grossesse et allaitement",
    "text": "Pendant la grossesse et l’allaitement, les seins deviennent plus gros, plus fermes et plus bosselés : c’est normal. Continuez à les regarder et à les palper une fois par mois ; si vous allaitez, faites-le après une tétée, quand le sein est moins plein. Signalez à votre médecin ou à votre sage-femme toute boule encore présente après une semaine. Une zone rouge, chaude et douloureuse, surtout avec de la fièvre, doit être examinée le jour même ou le lendemain."
  },
  "adolescent": {
    "title": "Si vos premières règles sont récentes",
    "text": "Les seins continuent de se développer pendant plusieurs années après les premières règles. Une petite boule ferme sous le mamelon, une sensibilité ou un sein plus gros que l’autre sont très fréquents pendant ces années. Pas besoin de chercher des boules chaque mois : apprenez simplement à connaître votre corps et, si quelque chose vous inquiète, parlez-en à un adulte de confiance ou à un médecin."
  }
};
