// French screening module (Français)
// 16 validated clinical instruments, 144 questions and result interpretations

export const SELF_HARM_NOTE = "Si vous pensez à vous faire du mal, ou s’il vous arrive de penser qu’il vaudrait mieux ne plus être en vie, prenez-le très au sérieux. Ce n’est en aucun cas une faiblesse : parlez-en immédiatement à un médecin, à un psychologue ou à un professionnel de santé de confiance. Demander de l’aide est essentiel et peut vous sauver la vie. Si vous pensez que vous pourriez vous faire du mal tout de suite, appelez le numéro d’urgence de votre pays ou rendez-vous aux urgences les plus proches.";

export const LIKERT4_RESULT = {
  "aboveCutoff": "Ce score montre des symptômes importants, qui méritent d’être évoqués avec un médecin, un psychologue ou un autre professionnel de santé.",
  "nearCutoff": "Vos symptômes sont légers. En parler peut aider : à une personne de confiance, à un médecin ou à un psychologue.",
  "belowCutoff": "Votre score est bas. Mais si vous allez mal ou si quelque chose vous pèse, n’hésitez jamais à en parler à un professionnel de santé."
};

export const PER_TOOL_RESULT = {
  "thyroid": {
    "hypoLabel": "Symptômes d’hypothyroïdie,",
    "hyperLabel": "Symptômes d’hyperthyroïdie",
    "hypoMsg": "Ces symptômes ont de nombreuses causes. Une simple prise de sang (dosage de la TSH) permet de savoir si la thyroïde est en cause ; parlez-en à votre médecin.",
    "hyperMsg": "Ces symptômes ont de nombreuses causes. Une simple prise de sang (dosage de la TSH) permet de savoir si la thyroïde est en cause ; parlez-en à votre médecin.",
    "noneMsg": "Vos réponses ne font pas ressortir de symptômes typiques de la thyroïde. S’ils persistent, un dosage de la TSH permet d’écarter un léger dérèglement."
  },
  "uterine": {
    "menoOverride": "Après la ménopause (12 mois ou plus sans règles), tout saignement, même quelques gouttes (spotting), doit être vu rapidement par un gynécologue. Ne repoussez pas cette consultation.",
    "intermenstrualNote": "Un léger saignement de temps en temps au moment de l’ovulation peut être normal. Mais si vous saignez entre les règles de façon répétée ou abondante, ou avec des douleurs pelviennes, prévoyez un examen gynécologique.",
    "riskMsg": "Signalez ces facteurs de risque à votre gynécologue lors de votre prochaine consultation.",
    "riskLabel": "Facteurs de risque",
    "emptyLabel": "Aucun saignement anormal ni facteur de risque majeur",
    "emptyMsg": "Vous n’avez signalé ni saignement anormal, ni facteur de risque majeur."
  },
  "endo": {
    "branches": [
      {
        "cls": "high",
        "title": "Signes évocateurs d’une endométriose ou d’une adénomyose",
        "lead": "Des règles très douloureuses que les anti-inflammatoires ne calment pas, avec des douleurs pendant les rapports, en allant à la selle ou en urinant, évoquent fortement une endométriose. Le diagnostic est souvent retardé de plusieurs années (en moyenne 4 à 12 ans environ selon les études) ; un bilan ciblé évite de souffrir plus longtemps.",
        "leadNoPeriodPain": "Vos symptômes, pris ensemble, sont une bonne raison pour qu’un médecin recherche une endométriose. Le diagnostic est souvent retardé de plusieurs années (en moyenne 4 à 12 ans environ selon les études) ; un bilan ciblé évite de souffrir plus longtemps.",
        "steps": [
          "Voir un spécialiste : prenez rendez-vous avec un gynécologue qui connaît bien l’endométriose, si possible dans un centre spécialisé, plutôt que de vous limiter à un contrôle de routine.",
          "Faire les bons examens : une échographie abdominale classique passe souvent à côté des lésions profondes. Demandez une échographie endovaginale spécialisée ou une IRM pelvienne avec un protocole dédié à l’endométriose.",
          "Parler des traitements : un progestatif ou une pilule œstroprogestative en continu peuvent calmer la douleur (ils soulagent les symptômes, mais il n’est pas démontré qu’ils arrêtent la progression de la maladie), avec une kinésithérapie spécialisée du périnée."
        ]
      },
      {
        "cls": "moderate",
        "title": "Symptômes à évoquer avec un médecin",
        "lead": "Vous avez signalé des symptômes que l’on retrouve dans les douleurs pelviennes chroniques. Ils ne sont pas propres à l’endométriose, mais toute douleur pelvienne qui dure justifie une consultation.",
        "leadBloatingOnly": "Les ballonnements, les nausées ou les troubles du transit autour des règles sont fréquents et n’évoquent pas à eux seuls une endométriose. S’ils vous gênent, ou si une douleur s’y ajoute, parlez-en à votre prochaine consultation.",
        "steps": [
          "Noter vos douleurs : dans le calendrier Dashtaan, indiquez leur intensité et le moment du cycle où elles surviennent.",
          "En parler au médecin : demandez à votre gynécologue s’il serait utile de prendre un anti-inflammatoire 24 à 48 heures avant le début des saignements, et de faire une échographie pelvienne."
        ]
      },
      {
        "cls": "low",
        "title": "Aucun signe d’alerte majeur de douleur pelvienne",
        "lead": "Vos réponses ne correspondent pas aux signes typiques d’une douleur pelvienne chronique ou d’une endométriose.",
        "steps": [
          "Rester attentive : refaites ce questionnaire si vos règles deviennent très douloureuses."
        ]
      }
    ],
    "flaggedHeading": "Symptômes douloureux signalés :",
    "stepsHeading": "Et maintenant :"
  },
  "hmb": {
    "branches": [
      {
        "cls": "high",
        "title": "Règles très abondantes et risque élevé d’anémie",
        "lead": "Vos réponses évoquent des pertes de sang supérieures à la normale, qui peuvent épuiser vos réserves de fer. Des règles très abondantes se soignent : vous n’avez pas à les subir.",
        "steps": [
          "Prise de sang : demandez une numération formule sanguine (NFS) et un dosage de la ferritine pour rechercher une carence en fer.",
          "Échographie pelvienne : elle permet de rechercher une cause dans l’utérus (fibromes, polypes ou adénomyose).",
          "Traitements : parlez avec votre médecin des options possibles (acide tranexamique, anti-inflammatoires pendant les règles ou DIU hormonal).",
        "Antécédents de saignement : demandez si un bilan de coagulation est nécessaire si vos règles ont toujours été abondantes, si vous avez beaucoup saigné après une extraction dentaire, une opération ou un accouchement, si vous avez facilement des bleus ou de longs saignements de nez, ou si un proche a un trouble de la coagulation."
        ]
      },
      {
        "cls": "moderate",
        "title": "Règles probablement abondantes",
        "lead": "Vos saignements sont plus abondants ou plus longs que la moyenne. Parlez-en à votre prochaine consultation gynécologique.",
        "steps": [
          "Prise de sang : faites contrôler votre hémoglobine et votre ferritine pour éviter une carence en fer durable.",
          "Suivi des règles : notez à chaque cycle le nombre de serviettes ou de tampons complètement imbibés, pour donner à votre médecin des informations précises.",
        "Antécédents de saignement : demandez si un bilan de coagulation est nécessaire si vos règles ont toujours été abondantes, si vous avez beaucoup saigné après une extraction dentaire, une opération ou un accouchement, si vous avez facilement des bleus ou de longs saignements de nez, ou si un proche a un trouble de la coagulation."
        ]
      },
      {
        "cls": "low",
        "title": "Saignements dans les limites normales",
        "lead": "Vos réponses n’évoquent ni pertes de sang excessives, ni risque accru d’anémie.",
        "steps": [
          "Au quotidien : gardez une alimentation qui apporte régulièrement du fer et de la vitamine C."
        ]
      },
      {
        "cls": "moderate",
        "title": "Vos règles ne semblent pas abondantes, mais vos symptômes sont à vérifier",
        "lead": "Une grande fatigue, des vertiges, une faiblesse, une pâleur ou un essoufflement peuvent avoir de nombreuses causes. Le manque de fer en est une, et il peut exister même sans règles abondantes.",
        "steps": [
          "Prise de sang : demandez à un médecin une numération formule sanguine (NFS) et un dosage de la ferritine. La ferritine peut révéler un manque de fer avant l’apparition d’une anémie.",
          "Si les résultats sont normaux : demandez au médecin de chercher d’autres causes, surtout si les symptômes persistent.",
          "N’attendez pas : si vous perdez connaissance, si vous avez mal dans la poitrine ou si vous êtes essoufflée même au repos, appelez les urgences tout de suite."
        ]
      }
    ],
    "flaggedHeading": "Symptômes signalés :",
    "stepsHeading": "Et maintenant :"
  },
  "isi": {
    "branches": [
      {
        "cls": "low",
        "title": "Pas d’insomnie significative",
        "lead": "Vous vous endormez et vous dormez dans des conditions normales en ce moment.",
        "steps": [
          "Gardez le rythme : couchez-vous et levez-vous à heures régulières, en semaine comme le week-end.",
          "Une chambre fraîche et sombre : l’obscurité favorise la production naturelle de mélatonine."
        ]
      },
      {
        "cls": "mild",
        "title": "Insomnie légère",
        "lead": "Votre sommeil est un peu perturbé. Changer quelques habitudes dès maintenant peut éviter que cela s’installe.",
        "steps": [
          "Moins de caféine : évitez les excitants (café, thé, boissons énergisantes, chocolat noir) après 14 h.",
          "La règle des 20 minutes : si vous ne dormez toujours pas après 20 minutes au lit, levez-vous et lisez sous une lumière douce jusqu’à avoir sommeil.",
          "Moins d’écrans : éteignez-les au moins 1 heure avant de vous coucher."
        ]
      },
      {
        "cls": "moderate",
        "title": "Insomnie modérée",
        "lead": "Votre sommeil se dégrade au point de peser sur votre énergie, votre concentration et votre humeur dans la journée. Il est conseillé d’en parler à un médecin.",
        "steps": [
          "Penser aux hormones : chez la femme, l’insomnie est souvent liée à la chute de la progestérone avant les règles, aux bouffées de chaleur de la ménopause ou à l’anxiété. Vous pouvez aussi remplir les questionnaires GAD-7 ou MRS.",
          "Thérapie cognitivo-comportementale de l’insomnie (TCC-I) : c’est le traitement de référence pour retrouver un bon sommeil sans dépendre de médicaments.",
          "Bilan médical : parlez avec votre médecin d’un dosage de la ferritine et du magnésium, et de la recherche d’une apnée du sommeil."
        ]
      },
      {
        "cls": "high",
        "title": "Insomnie sévère",
        "lead": "Votre manque de sommeil pèse lourdement sur votre santé physique et mentale. Il faut consulter un médecin.",
        "steps": [
          "Voir un spécialiste : prenez rendez-vous avec un médecin du sommeil ou un psychiatre.",
          "Éviter l’automédication : pris sans suivi, les somnifères en vente libre abîment le sommeil profond et le sommeil paradoxal, ceux qui réparent.",
          "Se vider la tête : notez vos soucis avant de vous coucher pour moins ruminer la nuit."
        ]
      }
    ],
    "flaggedHeading": "",
    "stepsHeading": "Et maintenant :"
  },
  "psst": {
    "branches": [
      {
        "cls": "high",
        "title": "Profil compatible avec un trouble dysphorique prémenstruel (TDPM)",
        "lead": "Vos symptômes sont sévères et pèsent lourdement sur votre quotidien dans les jours qui précèdent les règles (phase lutéale). Le TDPM est un trouble neurobiologique reconnu, et il se soigne.",
        "steps": [
          "Suivi quotidien : remplissez chaque jour le questionnaire DRSP dans Dashtaan pendant au moins 2 cycles de suite. Le diagnostic de TDPM repose sur des relevés faits au jour le jour ; Dashtaan en tire un résumé pour votre médecin.",
          "Voir un spécialiste : parlez de ces résultats avec un gynécologue ou un psychiatre. Les traitements de premier choix sont les ISRS (en continu ou seulement en deuxième partie de cycle) ou un traitement hormonal ciblé.",
          "Au quotidien : la semaine avant les règles, réduisez la caféine, les sucres raffinés et le sel, avec du magnésium si votre médecin est d’accord. Ne prenez pas de fortes doses de vitamine B6 : sans avis médical, restez sous 12 mg par jour au total, alimentation comprise. Des doses élevées prolongées peuvent abîmer les nerfs."
        ]
      },
      {
        "cls": "moderate",
        "title": "Syndrome prémenstruel (SPM) modéré à sévère",
        "lead": "Avant les règles, vos symptômes physiques et émotionnels sont marqués et gênent nettement votre quotidien.",
        "steps": [
          "Alimentation : privilégiez les glucides complexes, qui stabilisent la glycémie pendant la phase lutéale.",
          "Compléments : du calcium chaque jour (1 000 à 1 200 mg) peut atténuer le SPM. Ne prenez pas de fortes doses de vitamine B6 : sans avis médical, restez sous 12 mg par jour au total, alimentation comprise.",
          "Avis médical : si les symptômes s’aggravent ou vous gênent au travail, consultez votre gynécologue."
        ]
      },
      {
        "cls": "low",
        "title": "Symptômes prémenstruels légers ou sans conséquence notable",
        "lead": "Ce que vous ressentez avant les règles reste dans les limites habituelles, sans vraiment perturber votre vie.",
        "steps": [
          "Au quotidien : dormez à heures régulières, buvez assez et bougez un peu dans les jours qui précèdent les règles."
        ]
      }
    ],
    "flaggedHeading": "",
    "stepsHeading": "Et maintenant :"
  },
  "cervical": {
    "chain": [
      {
        "cls": "low",
        "msg": "Après une ablation totale de l’utérus et du col pour une cause bénigne, le dépistage du col n’est généralement plus nécessaire. Signalez tout nouveau symptôme à votre médecin."
      },
      {
        "cls": null,
        "msg": "En France, le dépistage est proposé à partir de 25 ans. Si vous n’avez jamais eu de rapport sexuel, votre risque est très faible, mais les virus HPV peuvent aussi se transmettre par contact, sans pénétration. Demandez à un médecin ou à une sage-femme si un test vous serait utile."
      },
      {
        "cls": null,
        "msg": "Le dépistage est sans danger pendant la grossesse. Si vous avez 25 ans ou plus et que vous n’êtes pas à jour, il peut se faire au premier examen prénatal, au premier trimestre, ou à la consultation qui suit l’accouchement. Parlez-en à votre médecin ou à votre sage-femme."
      },
      {
        "cls": null,
        "msg": "En France, le dépistage commence à 25 ans. Avant, il n’est généralement pas conseillé, que vous ayez déjà eu des rapports sexuels ou non. Si votre système immunitaire est affaibli, demandez à votre médecin quand commencer. À tout âge, consultez si vous saignez après un rapport ou entre vos règles."
      },
      {
        "cls": null,
        "msg": "Avec un système immunitaire affaibli, le dépistage est plus rapproché. En France, la Haute Autorité de santé recommande un frottis par an de 25 à 29 ans, puis un test HPV à partir de 30 ans, tous les 3 ans si le résultat est normal. Avec le VIH, le rythme est différent. Après 65 ans, la suite se décide au cas par cas. Voyez avec votre médecin ce qui vous convient."
      },
      {
        "cls": null,
        "msg": "On n’arrête le dépistage à 65 ans qu’après des tests réguliers aux résultats normaux. Comme vous n’avez jamais fait ce test, parlez-en à un médecin ou à une sage-femme."
      },
      {
        "cls": null,
        "msg": "Après 65 ans, le dépistage peut s’arrêter si vos deux derniers tests étaient normaux. Le dernier date de plus de 3 ans : si vous n’êtes pas sûre d’avoir eu ces deux tests normaux, demandez à un médecin ou à une sage-femme s’il faut en refaire un."
      },
      {
        "cls": null,
        "msg": "Après 65 ans, le dépistage peut s’arrêter si vos deux derniers tests étaient normaux. Décidez-en avec votre médecin ou votre sage-femme."
      },
      {
        "cls": null,
        "msg": "Entre 25 et 29 ans, la France recommande un frottis, l’examen des cellules au microscope : deux à un an d’intervalle puis, s’ils sont normaux, un autre 3 ans plus tard. Le rythme est le même si vous êtes vaccinée contre les HPV."
      },
      {
        "cls": null,
        "msg": "De 30 à 65 ans, la France recommande un test HPV tous les 5 ans. Si vous n’avez jamais fait de test, ou si le dernier était un frottis il y a plus de 3 ans, prenez rendez-vous avec un médecin ou une sage-femme. Si c’était un test HPV normal, le suivant se fait 5 ans après."
      },
      {
        "cls": null,
        "msg": "Votre dépistage semble à jour. De 30 à 65 ans, la France recommande un test HPV tous les 5 ans ; après un frottis normal, il se fait 3 ans plus tard. Demandez à votre médecin ou à votre sage-femme la date du prochain."
      }
    ],
    "bandLabel": "Pas de dépistage nécessaire pour l’instant"
  }
};

export const YESNO_SCALE = [
  "Oui",
  "Non"
];

export const YESNO_RESULT = {
  "iof": {
    "shape": "anyYes",
    "emptyMsg": "Vous n’avez signalé aucun facteur de risque majeur d’ostéoporose. Continuez à prendre soin de vos os : alimentation équilibrée et activité physique régulière, avec de la marche ou des charges.",
    "flaggedMsg": "Selon l’IOF, répondre « Oui » ne veut pas dire que vous avez une ostéoporose. Certains facteurs de risque méritent toutefois d’être évoqués avec votre médecin, pour savoir si une ostéodensitométrie (DEXA) est utile.",
    "ageOnlyMsg": "L’âge seul n’est pas une raison de demander une ostéodensitométrie. En France, elle est conseillée après la ménopause s’il existe un facteur de risque : fracture du col du fémur chez votre père ou votre mère, ménopause avant 40 ans, indice de masse corporelle inférieur à 19 ou corticoïdes pendant plus de 3 mois. Elle l’est aussi, à tout âge, après une fracture sans choc violent."
  },
  "breast": {
    "shape": "anyYes",
    "overrideNote": "Si vous avez ne serait-ce qu’un seul de ces signes, prenez rapidement rendez-vous pour être examinée par un médecin. La plupart des anomalies du sein sont bénignes, mais un examen est indispensable.",
    "emptyBandLabel": "Aucun signe d’alerte signalé",
    "emptyMsg": "Vous n’avez signalé aucun signe d’alerte. Continuez votre autopalpation chaque mois, idéalement 3 à 5 jours après la fin de vos règles."
  },
  "cvd": {
    "shape": "countBands",
    "bands": [
      {
        "max": 1,
        "cls": "low",
        "msg": "Vous avez peu de facteurs de risque. Faites quand même contrôler régulièrement votre tension et votre cholestérol."
      },
      {
        "max": 3,
        "cls": "moderate",
        "msg": "Vous avez plusieurs facteurs de risque. Il est conseillé de faire contrôler votre tension, votre cholestérol et votre glycémie par un médecin."
      },
      {
        "max": 99,
        "cls": "high",
        "msg": "Vous avez plusieurs facteurs de risque cardiovasculaire. Prenez rendez-vous avec un professionnel de santé pour un bilan complet."
      }
    ],
    "majorMsg": "À lui seul, ce facteur compte pour votre cœur. Il est conseillé de faire contrôler votre tension, votre glycémie et votre cholestérol, et d’en parler à un médecin.",
    "extra": ""
  }
};

export const SCREENING_CARDS = {
  "phq9": {
    "title": "Dépression (PHQ-9)",
    "desc": "9 questions courtes sur votre humeur et votre envie de faire les choses, sur les 2 dernières semaines."
  },
  "gad7": {
    "title": "Anxiété (GAD-7)",
    "desc": "7 questions courtes sur l’inquiétude et la tension."
  },
  "iof": {
    "title": "Ostéoporose : êtes-vous à risque ? (IOF)",
    "desc": "18 questions, par oui ou par non, de la Fondation internationale contre l’ostéoporose."
  },
  "cvd": {
    "title": "Vos facteurs de risque cardiovasculaire",
    "desc": "Tension, tabac, diabète et antécédents familiaux."
  },
  "perinatal": {
    "title": "Moral après l’accouchement",
    "desc": "Dépression (Whooley) et anxiété (GAD-2) après une naissance."
  },
  "thyroid": {
    "title": "Symptômes de la thyroïde",
    "desc": "Les signes d’une thyroïde trop lente ou trop active."
  },
  "breast": {
    "title": "Santé des seins",
    "desc": "Les changements des seins à faire examiner par un médecin."
  },
  "uterine": {
    "title": "Utérus et saignements",
    "desc": "Saignements anormaux et facteurs de risque de cancer de l’endomètre."
  },
  "cervical": {
    "title": "Frottis et test HPV",
    "desc": "À quel rythme les faire, selon votre âge, vos antécédents et les recommandations."
  },
  "findrisc": {
    "title": "Diabète de type 2 (FINDRISC)",
    "desc": "Un questionnaire validé pour estimer votre risque sur 10 ans, sans prise de sang."
  },
  "padfinder": {
    "title": "Trouver la bonne protection",
    "desc": "6 questions sur votre flux, votre peau et vos sous-vêtements."
  },
  "psst": {
    "title": "Symptômes d’avant les règles (PSST)",
    "desc": "19 questions pour repérer un SPM modéré à sévère ou un trouble dysphorique prémenstruel."
  },
  "hmb": {
    "title": "Règles abondantes (HMB)",
    "desc": "6 questions pour savoir si votre flux est excessif et s’il existe un risque d’anémie."
  },
  "mrs": {
    "title": "Échelle d’évaluation de la ménopause (MRS)",
    "desc": "11 questions sur les symptômes physiques, psychologiques et urogénitaux."
  },
  "endo": {
    "title": "Douleurs pelviennes et endométriose (4D)",
    "desc": "6 questions sur les douleurs pendant les règles, les rapports, et en allant aux toilettes."
  },
  "isi": {
    "title": "Insomnie (ISI)",
    "desc": "7 questions sur l’endormissement, les réveils nocturnes et la fatigue dans la journée."
  },
  "threeiq": {
    "title": "Fuites urinaires (3IQ)",
    "desc": "3 questions pour distinguer les fuites à l’effort, sur envie pressante ou mixtes."
  }
};

export const SCREENING_TOOLS = {
  "psst": {
    "eyebrow": "Syndrome prémenstruel et TDPM",
    "title": "Outil de dépistage des symptômes prémenstruels (PSST)",
    "lead": "Avez-vous ces symptômes dans les jours qui précèdent vos règles (phase lutéale), et disparaissent-ils rapidement une fois les saignements commencés ? Indiquez leur intensité sur vos derniers cycles.",
    "type": "custom",
    "options": [
      "Pas du tout / Minime",
      "Léger",
      "Modéré",
      "Sévère"
    ],
    "sections": [
      {
        "at": 0,
        "title": "Symptômes émotionnels, comportementaux et physiques"
      },
      {
        "at": 14,
        "title": "Impact sur le fonctionnement et la vie quotidienne"
      }
    ],
    "questions": [
      "Humeur dépressive, tristesse, désespoir ou sentiment de dévalorisation",
      "Anxiété, tension nerveuse, appréhension ou sensation d’être à bout",
      "Envie de pleurer, sautes d’humeur soudaines ou sensibilité accrue au rejet",
      "Colère persistante, irritabilité ou conflits interpersonnels fréquents",
      "Baisse d’intérêt pour les activités professionnelles ou scolaires",
      "Baisse d’intérêt pour les responsabilités ménagères",
      "Baisse d’intérêt pour les activités sociales et les relations",
      "Difficultés de concentration ou sensation de ralentissement mental",
      "Fatigue, manque d’énergie ou baisse de tonus",
      "Modifications de l’appétit, hyperphagie ou fringales spécifiques",
      "Insomnie ou sommeil perturbé",
      "Hypersomnie ou besoin excessif de dormir",
      "Sentiment d’être dépassée ou incapable de faire face",
      "Symptômes physiques (tension mammaire, maux de tête, douleurs musculaires/articulaires, gonflements ou prise de poids)",
      "Ces symptômes nuisent-ils à votre productivité professionnelle ou scolaire ?",
      "Ces symptômes provoquent-ils des conflits avec vos collègues ou camarades ?",
      "Ces symptômes entraînent-ils des tensions avec votre partenaire ou votre famille ?",
      "Ces symptômes limitent-ils vos loisirs ou vos activités sociales ?",
      "Ces symptômes perturbent-ils les tâches ou responsabilités ménagères ?"
    ]
  },
  "mrs": {
    "eyebrow": "Périménopause et ménopause",
    "title": "Échelle d’évaluation de la ménopause (MRS)",
    "lead": "Au cours du dernier mois, à quel point chacun de ces symptômes vous a-t-il gênée ? Cette échelle internationale validée mesure leur intensité dans trois domaines.",
    "type": "custom",
    "options": [
      "Aucun",
      "Léger",
      "Modéré",
      "Sévère",
      "Très sévère"
    ],
    "max": 44,
    "sections": [
      {
        "at": 0,
        "title": "Symptômes somato-végétatifs"
      },
      {
        "at": 4,
        "title": "Symptômes psychologiques"
      },
      {
        "at": 8,
        "title": "Symptômes urogénitaux"
      }
    ],
    "questions": [
      "Bouffées de chaleur, sueurs soudaines ou sueurs nocturnes",
      "Gêne cardiaque (palpitations, accélération du rythme cardiaque ou oppression thoracique)",
      "Troubles du sommeil (difficultés d’endormissement, réveils nocturnes ou réveil précoce)",
      "Douleurs musculaires et articulaires (courbatures, raideurs articulaires)",
      "Humeur dépressive (moral bas, tristesse, manque d’entrain ou larmes faciles)",
      "Irritabilité (nervosité, agressivité ou impatience)",
      "Anxiété (angoisse intérieure, sensation de panique ou inquiétude inexpliquée)",
      "Épuisement physique et mental (baisse de rendement, trous de mémoire, manque de concentration)",
      "Troubles sexuels (changement du désir, baisse de satisfaction ou douleurs lors des rapports)",
      "Troubles vésicaux (mictions plus fréquentes, impériosités ou fuites urinaires à la toux/à l’éternuement)",
      "Sécheresse vaginale, brûlures ou irritations locales"
    ]
  },
  "phq9": {
    "eyebrow": "Dépistage de la dépression",
    "title": "Questionnaire sur la santé du patient (PHQ-9)",
    "lead": "Au cours des 2 dernières semaines, à quelle fréquence avez-vous été gênée par les problèmes suivants ?",
    "type": "likert4",
    "options": [
      "Jamais",
      "Plusieurs jours",
      "Plus de la moitié du temps",
      "Presque tous les jours"
    ],
    "max": 27,
    "cutoff": 10,
    "selfHarmIndex": 8,
    "questions": [
      "Peu d’intérêt ou de plaisir à faire les choses",
      "Sentiment de tristesse, d’abattement ou de désespoir",
      "Difficultés à s’endormir ou à rester endormie, ou au contraire trop dormir",
      "Sentiment de fatigue ou manque d’énergie",
      "Perte d’appétit ou alimentation excessive",
      "Mauvaise opinion de vous-même — sentiment d’être une ratée, d’avoir déçu votre famille ou vous-même",
      "Difficultés de concentration, par exemple pour lire le journal ou regarder la télévision",
      "Ralentissement des mouvements ou de la parole au point que d’autres aient pu le remarquer, ou au contraire agitation vous faisant bouger beaucoup plus que d’habitude",
      "Pensées selon lesquelles il vaudrait mieux être morte ou envies de vous faire du mal"
    ],
    "bands": [
      {
        "max": 4,
        "label": "Minime",
        "cls": "low"
      },
      {
        "max": 9,
        "label": "Léger",
        "cls": "mild"
      },
      {
        "max": 14,
        "label": "Modéré",
        "cls": "moderate"
      },
      {
        "max": 19,
        "label": "Moyennement sévère",
        "cls": "high"
      },
      {
        "max": 27,
        "label": "Sévère",
        "cls": "high"
      }
    ]
  },
  "gad7": {
    "eyebrow": "Dépistage de l’anxiété",
    "title": "Échelle du trouble anxieux généralisé (GAD-7)",
    "lead": "Au cours des 2 dernières semaines, à quelle fréquence avez-vous été gênée par les problèmes suivants ?",
    "type": "likert4",
    "options": [
      "Jamais",
      "Plusieurs jours",
      "Plus de la moitié du temps",
      "Presque tous les jours"
    ],
    "max": 21,
    "cutoff": 10,
    "nearCutoff": 8,
    "questions": [
      "Se sentir nerveuse, anxieuse ou à cran",
      "Ne pas pouvoir s’empêcher de s’inquiéter ou ne pas arriver à contrôler ses inquiétudes",
      "Trop s’inquiéter pour différentes choses",
      "Avoir du mal à se détendre",
      "Être si agitée qu’il est difficile de rester assise tranquillement",
      "Devenir facilement contrariée ou irritable",
      "Avoir peur, comme si quelque chose de terrible allait arriver"
    ],
    "bands": [
      {
        "max": 4,
        "label": "Minime",
        "cls": "low"
      },
      {
        "max": 9,
        "label": "Léger",
        "cls": "mild"
      },
      {
        "max": 14,
        "label": "Modéré",
        "cls": "moderate"
      },
      {
        "max": 21,
        "label": "Sévère",
        "cls": "high"
      }
    ]
  },
  "hmb": {
    "eyebrow": "Pertes de sang pendant les règles",
    "title": "Règles abondantes (HMB)",
    "lead": "Des règles qui perturbent votre quotidien ou vous épuisent ne sont pas normales. Ces 6 questions, fondées sur les recommandations de l’ACOG et des CDC américains, vous aident à savoir si vos pertes de sang justifient une consultation.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Abondance et durée"
      },
      {
        "at": 4,
        "title": "Effets au quotidien et signes d’anémie"
      }
    ],
    "questions": [
      "Pendant vos jours les plus abondants, devez-vous changer de serviette ou de tampon toutes les 1 à 2 heures parce qu’il est complètement imbibé ?",
      "Portez-vous deux protections à la fois (un tampon et une serviette, par exemple), ou vous réveillez-vous la nuit pour en changer et éviter les fuites ?",
      "Avez-vous de gros caillots de sang (plus de 2,5 cm, soit la taille d’une pièce de monnaie) ?",
      "Vos règles durent-elles d’habitude plus de 7 jours ?",
      "Vos règles vous empêchent-elles de travailler, de faire du sport ou de sortir comme d’habitude ?",
      "Pendant ou après vos règles, êtes-vous très fatiguée, étourdie, faible, pâle ou essoufflée au moindre effort ?"
    ]
  },
  "iof": {
    "eyebrow": "Risque d’ostéoporose",
    "title": "Test du risque d’ostéoporose en 1 minute (IOF)",
    "lead": "18 questions, par oui ou par non, élaborées par la Fondation internationale contre l’ostéoporose (IOF). Répondre « Oui » ne veut pas dire que vous avez une ostéoporose, mais que certains facteurs de risque méritent d’être évoqués avec votre médecin.",
    "type": "yesno",
    "questions": [
      "L’un de vos parents a-t-il eu une ostéoporose diagnostiquée, ou s’est-il cassé un os après une chute banale (de sa hauteur ou moins) ?",
      "L’un de vos parents avait-il le haut du dos très voûté (« bosse de sorcière ») ?",
      { "text": "Avez-vous 40 ans ou plus ?", "group": "age" },
      "Vous êtes-vous déjà cassé un os à l’âge adulte après une chute sans gravité ?",
      "Tombez-vous souvent (plus d’une fois au cours de l’année écoulée), ou avez-vous peur de tomber parce que vous vous sentez fragile ?",
      "Après l’âge de 40 ans, avez-vous perdu plus de 3 cm de taille ?",
      "Êtes-vous en dessous d’un poids normal (indice de masse corporelle, ou IMC, inférieur à 19 kg/m²) ?",
      "Avez-vous déjà pris des corticoïdes par la bouche (prednisone ou cortisone, par exemple) pendant plus de 3 mois de suite ?",
      "Vous a-t-on déjà diagnostiqué une polyarthrite rhumatoïde ?",
      "Vous a-t-on déjà diagnostiqué une thyroïde trop active (hyperthyroïdie) ou des parathyroïdes trop actives (hyperparathyroïdie) ?",
      "Si vous avez 45 ans ou plus : votre ménopause est-elle arrivée avant 45 ans ?",
      "Vos règles se sont-elles déjà arrêtées pendant 12 mois de suite (en dehors d’une grossesse, de la ménopause ou d’une ablation de l’utérus) ?",
      "Vous a-t-on retiré les ovaires avant 50 ans, sans traitement hormonal substitutif (THS) ensuite ?",
      "Buvez-vous régulièrement plus de 2 verres standard d’alcool par jour ?",
      "Fumez-vous, ou avez-vous déjà fumé ?",
      "Bougez-vous moins de 30 minutes par jour (ménage, marche, course, jardinage) ?",
      "Évitez-vous les produits laitiers sans prendre de calcium en complément ?",
      "Passez-vous moins de 10 minutes par jour dehors sans prendre de vitamine D en complément ?"
    ]
  },
  "cvd": {
    "eyebrow": "Risque cardiovasculaire",
    "title": "Vos facteurs de risque cardiovasculaire",
    "lead": "Ce questionnaire s’appuie sur les principaux facteurs de risque retenus par l’OMS. Il ne calcule pas un risque chiffré : il dresse la liste des points à aborder avec votre médecin.",
    "type": "yesno",
    "questions": [
      "Avez-vous 40 ans ou plus ?",
      { "text": "Si vous avez mesuré votre tension, le chiffre le plus haut (la systolique) a-t-il dépassé 140 mmHg ?", "group": "major" },
      "Fumez-vous, ou avez-vous arrêté il y a moins d’un an ?",
      { "text": "Avez-vous du diabète, ou un médecin vous a-t-il dit que votre glycémie était élevée ?", "group": "major" },
      "L’un de vos parents, frères ou sœurs a-t-il eu une maladie cardiaque ou un AVC à un âge précoce (avant 55 ans pour un homme, avant 65 ans pour une femme) ?",
      "Êtes-vous en surpoids ou en situation d’obésité ?",
      "Bougez-vous moins de 30 minutes par jour ?",
      "Votre ménopause est-elle arrivée tôt (avant 45 ans), ou vous a-t-on retiré les ovaires ?"
    ]
  },
  "perinatal": {
    "eyebrow": "Santé mentale après la naissance",
    "title": "Dépression et anxiété après l’accouchement (Whooley + GAD-2)",
    "lead": "Deux questionnaires courts réunis, comme le recommande le NICE britannique : l’un sur la dépression (questions de Whooley), l’autre sur l’anxiété (GAD-2).",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Dépression (questions de Whooley)"
      },
      {
        "at": 3,
        "title": "Anxiété (GAD-2)"
      }
    ],
    "questions": [
      "Au cours du mois écoulé, avez-vous souvent été gênée par un sentiment de tristesse, de déprime ou de désespoir ?",
      "Au cours du mois écoulé, avez-vous souvent été gênée par un manque d’intérêt ou de plaisir à faire les choses ?",
      "Si vous avez répondu « Oui » à l’une des deux questions précédentes : est-ce quelque chose pour lequel vous aimeriez être aidée ?",
      {
        "text": "Au cours des 2 dernières semaines, à quelle fréquence vous êtes-vous sentie nerveuse, anxieuse ou à cran ?",
        "options": [
          "Jamais",
          "Plusieurs jours",
          "Plus de la moitié du temps",
          "Presque tous les jours"
        ]
      },
      {
        "text": "Au cours des 2 dernières semaines, à quelle fréquence avez-vous été incapable de cesser de vous inquiéter ou de contrôler vos soucis ?",
        "options": [
          "Jamais",
          "Plusieurs jours",
          "Plus de la moitié du temps",
          "Presque tous les jours"
        ]
      }
    ]
  },
  "thyroid": {
    "eyebrow": "Thyroïde",
    "title": "Symptômes de la thyroïde",
    "lead": "Pour voir si vos symptômes ressemblent plutôt à ceux d’une hypothyroïdie ou d’une hyperthyroïdie, et préparer la discussion avec votre médecin.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Signes d’hypothyroïdie (thyroïde trop lente)"
      },
      {
        "at": 8,
        "title": "Signes d’hyperthyroïdie (thyroïde trop active)"
      }
    ],
    "questions": [
      {
        "text": "Êtes-vous toujours fatiguée ou sans énergie, sans raison claire ?",
        "group": "hypo"
      },
      {
        "text": "Avez-vous pris du poids sans changer ni votre alimentation, ni votre activité physique ?",
        "group": "hypo"
      },
      {
        "text": "Êtes-vous beaucoup plus frileuse que votre entourage ?",
        "group": "hypo"
      },
      {
        "text": "Avez-vous la peau très sèche ou perdez-vous plus de cheveux que d’habitude ?",
        "group": "hypo"
      },
      {
        "text": "Êtes-vous constipée en permanence ?",
        "group": "hypo"
      },
      {
        "text": "Vos règles sont-elles devenues plus abondantes ou irrégulières ?",
        "group": "hypo"
      },
      {
        "text": "Avez-vous le moral bas, l’esprit au ralenti ou des trous de mémoire ?",
        "group": "hypo"
      },
      {
        "text": "Votre voix est-elle devenue rauque, ou avez-vous un gonflement à la base du cou ?",
        "group": "hypo"
      },
      {
        "text": "Avez-vous maigri sans l’avoir cherché ?",
        "group": "hyper"
      },
      {
        "text": "Avez-vous des palpitations ou le cœur qui bat vite au repos ?",
        "group": "hyper"
      },
      {
        "text": "Vos mains tremblent-elles légèrement, ou vos muscles se contractent-ils tout seuls ?",
        "group": "hyper"
      },
      {
        "text": "Êtes-vous plus nerveuse, irritable ou anxieuse que d’habitude ?",
        "group": "hyper"
      },
      {
        "text": "Supportez-vous mal la chaleur, ou transpirez-vous beaucoup ?",
        "group": "hyper"
      },
      {
        "text": "Vos règles sont-elles devenues nettement moins abondantes ou espacées ?",
        "group": "hyper"
      },
      {
        "text": "Avez-vous depuis longtemps du mal à vous endormir ou à rester endormie ?",
        "group": "hyper"
      },
      {
        "text": "Avez-vous le cou visiblement gonflé ou les yeux qui ressortent (exophtalmie) ?",
        "group": "hyper"
      }
    ]
  },
  "breast": {
    "eyebrow": "Santé des seins",
    "title": "Seins : les signes d’alerte",
    "lead": "Les changements des seins qui doivent être examinés rapidement par un médecin.",
    "type": "yesno",
    "questions": [
      "Avez-vous remarqué une nouvelle boule ou une zone épaissie dans un sein ou sous le bras ?",
      "L’un de vos seins a-t-il nettement changé de taille ou de forme ?",
      "La peau d’un sein est-elle plissée, creusée ou d’aspect « peau d’orange » ?",
      "L’un de vos mamelons est-il rentré récemment vers l’intérieur, ou a-t-il changé de direction ?",
      "Un seul de vos mamelons coule-t-il tout seul, sans que vous le pressiez (liquide clair, ambré ou taché de sang) ?",
      "La peau du sein ou de l’aréole est-elle rouge, irritée ou pèle-t-elle, sans que cela guérisse ?",
      "Avez-vous une douleur permanente à un endroit précis du sein, qui ne varie pas avec votre cycle ?"
    ]
  },
  "uterine": {
    "eyebrow": "Utérus et saignements",
    "title": "Saignements anormaux et facteurs de risque",
    "lead": "Pour distinguer les saignements après la ménopause de ceux qui surviennent entre les règles, et repérer les facteurs de risque liés à l’endomètre.",
    "type": "yesno",
    "questions": [
      {
        "text": "Si vous êtes ménopausée (pas de règles depuis 12 mois ou plus) : avez-vous eu des saignements ou des traces de sang (spotting), même quelques gouttes ?",
        "group": "override_menopause"
      },
      {
        "text": "Si vous n’êtes pas ménopausée : avez-vous régulièrement des saignements ou du spotting entre vos règles ?",
        "group": "override_intermenstrual"
      },
      {
        "text": "Êtes-vous en surpoids ou en situation d’obésité ?",
        "group": "risk"
      },
      {
        "text": "Avez-vous du diabète ?",
        "group": "risk"
      },
      {
        "text": "Avez-vous un syndrome des ovaires polykystiques (SOPK) ?",
        "group": "risk"
      },
      {
        "text": "Est-il vrai que vous n’avez jamais accouché ?",
        "group": "risk"
      },
      {
        "text": "Prenez-vous ou avez-vous pris du tamoxifène ?",
        "group": "risk"
      },
      {
        "text": "Y a-t-il eu dans votre famille des cancers de l’utérus ou du côlon (syndrome de Lynch) ?",
        "group": "risk"
      }
    ]
  },
  "cervical": {
    "eyebrow": "Cancer du col de l’utérus",
    "title": "Quand faire un frottis ou un test HPV ?",
    "lead": "Pour connaître le rythme de dépistage conseillé en France, selon votre âge, vos rapports sexuels passés, une grossesse en cours, une ablation de l’utérus et votre dernier test. Dans un autre pays, l’âge et le rythme peuvent être différents.",
    "type": "custom",
    "questions": [
      {
        "text": "Quel est votre âge ?",
        "options": [
          "Moins de 25 ans",
          "De 25 à 29 ans",
          "De 30 à 65 ans",
          "Plus de 65 ans"
        ]
      },
      {
        "text": "Avez-vous déjà eu des rapports sexuels ?",
        "options": [
          "Oui",
          "Non"
        ]
      },
      {
        "text": "Vous a-t-on retiré l’utérus et le col (hystérectomie totale) pour une cause non cancéreuse ?",
        "options": [
          "Oui",
          "Non"
        ]
      },
      {
        "text": "Êtes-vous enceinte ?",
        "options": [
          "Oui",
          "Non"
        ]
      },
      {
        "text": "À quand remonte votre dernier frottis ou test HPV ?",
        "options": [
          "Je n’en ai jamais fait",
          "Il y a moins d’un an",
          "Il y a 1 à 3 ans",
          "Il y a plus de 3 ans"
        ]
      },
      {
        "text": "Votre système immunitaire est-il affaibli (VIH, greffe d’organe ou traitement immunosuppresseur) ?",
        "options": [
          "Oui",
          "Non"
        ]
      }
    ]
  },
  "endo": {
    "eyebrow": "Douleurs pelviennes chroniques",
    "title": "Douleurs pelviennes et endométriose (4D)",
    "lead": "Des règles très douloureuses ne sont pas normales. Ces 6 questions passent en revue les quatre douleurs typiques (les « 4D » : dysménorrhée, dyspareunie, dyschésie, dysurie), pour savoir s’il faut voir un spécialiste.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Douleurs liées au cycle"
      },
      {
        "at": 4,
        "title": "Douleurs persistantes et symptômes digestifs"
      }
    ],
    "questions": [
      "Vos règles sont-elles si douloureuses que les antidouleurs habituels ne suffisent pas et que vous devez manquer le travail, les cours ou vos activités ?",
      "Avez-vous une douleur profonde, lancinante ou vive dans le bassin ou le bas-ventre pendant ou après un rapport sexuel ?",
      "Pendant vos règles, avez-vous très mal en allant à la selle, des élancements dans le rectum ou besoin de forcer avec douleur ?",
      "Pendant vos règles, avez-vous des brûlures, des spasmes de la vessie ou une pesanteur en urinant (sans infection urinaire) ?",
      "En dehors de vos règles, avez-vous depuis plus de 6 mois une douleur pelvienne, un tiraillement dans l’aine ou une lourdeur dans le bas-ventre ?",
      "Pendant vos règles, votre ventre gonfle-t-il soudainement et nettement (« endo belly »), avez-vous des nausées, ou une alternance de diarrhée et de constipation ?"
    ]
  },
  "isi": {
    "eyebrow": "Qualité du sommeil",
    "title": "Insomnie (ISI)",
    "lead": "Pensez à votre sommeil des 2 dernières semaines. Les hormones, le stress et le mode de vie influencent directement ce score.",
    "type": "custom",
    "max": 28,
    "questions": [
      {
        "text": "Difficulté d’endormissement :",
        "options": [
          "Aucune",
          "Légère",
          "Modérée",
          "Sévère",
          "Très sévère"
        ]
      },
      {
        "text": "Difficulté à maintenir le sommeil (réveils en milieu de nuit) :",
        "options": [
          "Aucune",
          "Légère",
          "Modérée",
          "Sévère",
          "Très sévère"
        ]
      },
      {
        "text": "Problème de réveil trop précoce le matin (incapacité à se rendormir) :",
        "options": [
          "Aucun",
          "Léger",
          "Modéré",
          "Sévère",
          "Très sévère"
        ]
      },
      {
        "text": "À quel point êtes-vous satisfaite ou insatisfaite de votre sommeil actuel ?",
        "options": [
          "Très satisfaite",
          "Satisfaite",
          "Neutre / Modérément insatisfaite",
          "Très insatisfaite",
          "Totalement insatisfaite"
        ]
      },
      {
        "text": "À quel point pensez-vous que vos difficultés de sommeil sont perceptibles par votre entourage quant à l’altération de votre qualité de vie ?",
        "options": [
          "Pas du tout",
          "Un peu",
          "Moyennement",
          "Beaucoup",
          "Énormément"
        ]
      },
      {
        "text": "À quel point vos difficultés actuelles de sommeil vous inquiètent-elles ou vous perturbent-elles ?",
        "options": [
          "Pas du tout",
          "Un peu",
          "Moyennement",
          "Beaucoup",
          "Énormément"
        ]
      },
      {
        "text": "Dans quelle mesure vos difficultés de sommeil perturbent-elles votre fonctionnement quotidien (fatigue, concentration, humeur) ?",
        "options": [
          "Pas du tout",
          "Un peu",
          "Moyennement",
          "Beaucoup",
          "Énormément"
        ]
      }
    ]
  },
  "threeiq": {
    "eyebrow": "Vessie et périnée",
    "title": "Quel type de fuites urinaires ? (3IQ)",
    "lead": "Les fuites urinaires sont fréquentes, elles se soignent très bien et vous n’avez pas à les supporter. Ces 3 questions aident à savoir de quel type il s’agit.",
    "type": "custom",
    "questions": [
      {
        "text": "Au cours des 3 derniers mois, avez-vous eu des fuites d’urine (même quelques gouttes) ?",
        "options": [
          "Oui",
          "Non"
        ]
      },
      {
        "text": "En général, dans quelles situations avez-vous ces fuites ?",
        "options": [
          "En toussant, en éternuant, en riant, en sautant, en faisant du sport ou en soulevant une charge",
          "Quand j’ai une envie soudaine et pressante, avant d’arriver aux toilettes",
          "Dans les deux cas (à l’effort et sur une envie soudaine)",
          "Sans lien clair avec l’effort ou l’envie (en continu ou pendant le sommeil, par exemple)"
        ]
      },
      {
        "text": "Et le plus souvent ?",
        "options": [
          "Surtout à l’effort : toux, éternuement, rire ou changement de position",
          "Surtout quand j’ai une envie pressante que je ne peux pas retenir",
          "Autant dans les deux cas",
          "Aucune de ces situations"
        ]
      }
    ]
  },
  "findrisc": {
    "eyebrow": "Risque de diabète de type 2",
    "title": "Risque de diabète (FINDRISC)",
    "lead": "Ce questionnaire finlandais validé estime, sans prise de sang, votre probabilité d’avoir un diabète de type 2 dans les 10 ans.",
    "type": "weighted",
    "max": 26,
    "questions": [
      {
        "text": "Quel est votre âge ?",
        "options": [
          {
            "label": "Moins de 45 ans",
            "points": 0
          },
          {
            "label": "De 45 à 54 ans",
            "points": 2
          },
          {
            "label": "De 55 à 64 ans",
            "points": 3
          },
          {
            "label": "Plus de 65 ans",
            "points": 4
          }
        ]
      },
      {
        "text": "Quel est votre indice de masse corporelle (IMC) ?",
        "options": [
          {
            "label": "Moins de 25 kg/m²",
            "points": 0
          },
          {
            "label": "De 25 à 30 kg/m²",
            "points": 1
          },
          {
            "label": "Plus de 30 kg/m²",
            "points": 3
          }
        ]
      },
      {
        "text": "Quel est votre tour de taille (mesuré au niveau du nombril) ?",
        "options": [
          {
            "label": "Moins de 80 cm",
            "points": 0
          },
          {
            "label": "De 80 à 88 cm",
            "points": 3
          },
          {
            "label": "Plus de 88 cm",
            "points": 4
          }
        ]
      },
      {
        "text": "Bougez-vous au moins 30 minutes par jour ?",
        "options": [
          {
            "label": "Oui",
            "points": 0
          },
          {
            "label": "Non",
            "points": 2
          }
        ]
      },
      {
        "text": "Mangez-vous des légumes ou des fruits tous les jours ?",
        "options": [
          {
            "label": "Oui",
            "points": 0
          },
          {
            "label": "Non",
            "points": 1
          }
        ]
      },
      {
        "text": "Avez-vous déjà pris régulièrement un traitement contre l’hypertension ?",
        "options": [
          {
            "label": "Non",
            "points": 0
          },
          {
            "label": "Oui",
            "points": 2
          }
        ]
      },
      {
        "text": "A-t-on déjà trouvé chez vous un taux de sucre élevé dans le sang (lors d’un bilan de santé ou d’une grossesse, par exemple) ?",
        "options": [
          {
            "label": "Non",
            "points": 0
          },
          {
            "label": "Oui",
            "points": 5
          }
        ]
      },
      {
        "text": "Quelqu’un de votre famille proche ou élargie a-t-il un diabète ?",
        "options": [
          {
            "label": "Non",
            "points": 0
          },
          {
            "label": "Oui : grand-parent, tante, oncle, cousin germain ou cousine germaine",
            "points": 3
          },
          {
            "label": "Oui : parent, frère, sœur ou enfant",
            "points": 5
          }
        ]
      }
    ],
    "bands": [
      {
        "max": 6,
        "label": "Faible",
        "cls": "low",
        "msg": "Votre risque sur 10 ans est faible (1 personne sur 100). Continuez à prendre soin de votre mode de vie."
      },
      {
        "max": 11,
        "label": "Légèrement élevé",
        "cls": "mild",
        "msg": "Votre risque est un peu plus élevé (1 personne sur 25). Il est conseillé de contrôler votre glycémie à jeun de temps en temps."
      },
      {
        "max": 14,
        "label": "Modéré",
        "cls": "moderate",
        "msg": "Votre risque est modéré (1 personne sur 6). Parlez avec votre médecin d’un dépistage par glycémie à jeun ou par dosage de l’HbA1c."
      },
      {
        "max": 20,
        "label": "Élevé",
        "cls": "high",
        "msg": "Votre risque est élevé (1 personne sur 3). Consultez votre médecin pour faire un bilan de glycémie et recevoir des conseils sur votre mode de vie."
      },
      {
        "max": 26,
        "label": "Très élevé",
        "cls": "high",
        "msg": "Votre risque est très élevé (1 personne sur 2). Prenez rapidement rendez-vous avec un professionnel de santé pour un bilan (glycémie à jeun ou HbA1c)."
      }
    ]
  }
};
