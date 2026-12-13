// French screening module (Français)
// 16 validated clinical instruments, 144 questions and result interpretations

export const SELF_HARM_NOTE = "Si vous avez des pensées autodestructrices ou le sentiment qu'il vaudrait mieux ne plus être en vie, prenez ces ressentis très au sérieux. Ce n'est en aucun cas un signe de faiblesse : parlez-en immédiatement à un médecin, un psychologue ou un professionnel de santé de confiance. Demander de l'aide et du soutien est une démarche essentielle et salvatrice.";

export const LIKERT4_RESULT = {
  "aboveCutoff": "Ce score indique des symptômes significatifs qui méritent d'être abordés avec un médecin, un psychologue ou un professionnel de santé.",
  "belowCutoff": "Votre score se situe dans une plage basse. Cependant, si vous ressentez de la détresse ou un mal-être, n'hésitez jamais à en parler avec un professionnel de santé."
};

export const PER_TOOL_RESULT = {
  "thyroid": {
    "hypoLabel": "Symptômes d'hypothyroïdie,",
    "hyperLabel": "Symptômes d'hyperthyroïdie",
    "hypoMsg": "Le profil de vos symptômes correspond principalement à une sous-activité de la thyroïde (hypothyroïdie). Il est recommandé de discuter d'un dosage sanguin de la TSH avec votre médecin.",
    "hyperMsg": "Le profil de vos symptômes correspond principalement à une suractivité de la thyroïde (hyperthyroïdie). Il est recommandé de consulter votre médecin pour un bilan de la TSH et des hormones thyroïdiennes.",
    "noneMsg": "Aucun profil caractéristique de symptômes thyroïdiens n'a été identifié. Si vos symptômes persistent, un dosage de routine de la TSH permet d'écarter un dérèglement thyroïdien infraclinique."
  },
  "uterine": {
    "menoOverride": "Tout saignement ou saignement minime (spotting) survenant après la ménopause (12 mois ou plus sans règles) doit toujours faire l'objet d'une évaluation rapide par un gynécologue. Ne différez pas cette consultation clinique.",
    "intermenstrualNote": "Un léger saignement intermenstruel occasionnel au moment de l'ovulation peut être physiologique. Cependant, si les saignements entre les règles sont récurrents, abondants ou accompagnés de douleurs pelviennes, prévoyez un examen gynécologique.",
    "riskMsg": "Signalez ces facteurs de risque à votre gynécologue lors de votre prochaine consultation de routine.",
    "riskLabel": "Facteurs de risque cliniques",
    "emptyLabel": "Aucun saignement anormal ni facteur de risque majeur",
    "emptyMsg": "Aucun saignement anormal ni facteur de risque clinique majeur n'a été rapporté."
  },
  "endo": {
    "branches": [
      {
        "cls": "high",
        "title": "Forte suspicion clinique d'endométriose / adénomyose",
        "lead": "Des douleurs menstruelles sévères ne répondant pas aux AINS usuels, associées à des douleurs pelviennes hors règles (dyspareunie, défécation douloureuse ou douleurs urinaires), constituent un fort indicateur clinique d'endométriose. Le diagnostic est souvent retardé de plusieurs années (les études rapportent des délais moyens d’environ 4 à 12 ans) ; une évaluation ciblée évite des souffrances prolongées.",
        "steps": [
          "Consultation spécialisée : Prenez rendez-vous avec un gynécologue spécialisé dans la prise en charge de l'endométriose ou en chirurgie gynécologique mini-invasive.",
          "Bilan d'imagerie pelvienne dédié : L'échographie abdominale standard passe fréquemment à côté des lésions profondes infiltrantes. Demandez une échographie endovaginale spécialisée ou une IRM pelvienne selon un protocole spécifique endométriose.",
          "Prise en charge médicale : Discutez des options médicales (traitement progestatif ou contraception œstroprogestative continue) pour contrôler la douleur (ces traitements soulagent les symptômes, mais il n’est pas démontré qu’ils arrêtent la progression de la maladie), associées à une kinésithérapie spécialisée du plancher pelvien."
        ]
      },
      {
        "cls": "moderate",
        "title": "Signaux d'alerte de douleurs pelviennes présents",
        "lead": "Vous avez signalé des symptômes caractéristiques de douleurs pelviennes chroniques. Bien qu'ils ne soient pas spécifiques de l'endométriose, toute douleur pelvienne chronique justifie une évaluation médicale.",
        "steps": [
          "Journal de la douleur : Notez l'intensité et le moment d'apparition de vos douleurs par rapport aux phases de votre cycle dans le calendrier Dashtaan.",
          "Bilan médical : Discutez avec votre gynécologue d'une prise anticipée d'AINS (dès 24 à 48 heures avant le début des saignements) et d'une échographie pelvienne de contrôle."
        ]
      },
      {
        "cls": "low",
        "title": "Aucun signal d'alerte majeur de douleur pelvienne signalé",
        "lead": "Vos réponses n'indiquent pas les tableaux cliniques typiques de douleurs pelviennes chroniques ou d'endométriose.",
        "steps": [
          "Suivi de routine : Réévaluez la situation si des douleurs menstruelles invalidantes apparaissent au cours des prochains cycles."
        ]
      }
    ],
    "flaggedHeading": "Symptômes douloureux signalés :",
    "stepsHeading": "Prochaines étapes recommandées :"
  },
  "hmb": {
    "branches": [
      {
        "cls": "high",
        "title": "Profil de saignements menstruels abondants + risque élevé d'anémie",
        "lead": "Vos réponses indiquent des pertes sanguines supérieures aux paramètres biologiques normaux, susceptibles d'épuiser vos réserves de fer. Les règles très abondantes se traitent médicalement et ne doivent pas être endurées comme une fatalité.",
        "steps": [
          "Bilan biologique essentiel : Demandez un hémogramme complet (NFS) et un dosage de la ferritine sérique pour dépister une carence en fer.",
          "Échographie pelvienne : Réalisez une échographie pelvienne pour rechercher des causes structurelles (fibromes utérins, polypes ou adénomyose).",
          "Options thérapeutiques : Discutez des traitements possibles avec votre médecin (acide tranexamique, AINS pendant les règles ou DIU hormonal).",
        "Antécédents de saignement : si vos règles sont abondantes depuis les premières, ou si vous avez beaucoup saigné après une extraction dentaire, une chirurgie ou un accouchement, faites facilement des bleus ou de longs saignements de nez, ou si un proche a un trouble de la coagulation, demandez si un bilan de coagulation est nécessaire."
        ]
      },
      {
        "cls": "moderate",
        "title": "Suspicion de ménorragie / flux abondant",
        "lead": "Le volume ou la durée de vos saignements dépassent les moyennes habituelles et justifient un point lors de votre prochaine consultation gynécologique.",
        "steps": [
          "Examens de laboratoire : Faites contrôler votre taux d'hémoglobine et votre ferritine pour prévenir une carence martiale chronique.",
          "Journal menstruel : Notez le nombre de serviettes ou tampons entièrement saturés par cycle pour fournir des données cliniques précises à votre médecin.",
        "Antécédents de saignement : si vos règles sont abondantes depuis les premières, ou si vous avez beaucoup saigné après une extraction dentaire, une chirurgie ou un accouchement, faites facilement des bleus ou de longs saignements de nez, ou si un proche a un trouble de la coagulation, demandez si un bilan de coagulation est nécessaire."
        ]
      },
      {
        "cls": "low",
        "title": "Volume de saignement dans les limites normales",
        "lead": "Votre profil de saignements n'indique pas de pertes sanguines excessives ni de risque accru d'anémie.",
        "steps": [
          "Suivi habituel : Maintenez un apport régulier en fer et en vitamine C dans votre alimentation."
        ]
      }
    ],
    "flaggedHeading": "Symptômes signalés :",
    "stepsHeading": "Prochaines étapes recommandées :"
  },
  "isi": {
    "branches": [
      {
        "cls": "low",
        "title": "Pas d'insomnie cliniquement significative",
        "lead": "La qualité de votre sommeil et votre délai d'endormissement se situent actuellement dans une plage normale et saine.",
        "steps": [
          "Maintenir l'hygiène du sommeil : Conservez des heures régulières de coucher et de lever en semaine comme le week-end.",
          "Environnement frais et obscur : Gardez votre chambre dans l'obscurité pour favoriser la sécrétion naturelle de mélatonine."
        ]
      },
      {
        "cls": "mild",
        "title": "Insomnie légère / infraclinique",
        "lead": "Vous présentez des perturbations légères du sommeil. Des ajustements précoces de vos habitudes de sommeil peuvent prévenir l'évolution vers une insomnie chronique.",
        "steps": [
          "Limite pour la caféine : Évitez les excitants (café, boissons énergisantes, thé, chocolat noir) après 14h00.",
          "Règle des 20 minutes : Si vous restez éveillée plus de 20 minutes au lit, levez-vous et lisez sous une lumière tamisée jusqu'à ressentir la fatigue.",
          "Gestion des écrans : Éteignez vos écrans et smartphones au moins 1 heure avant de vous coucher."
        ]
      },
      {
        "cls": "moderate",
        "title": "Insomnie clinique modérée",
        "lead": "La dégradation de la qualité de votre sommeil a un impact sensible sur votre énergie diurne, votre concentration et votre humeur. Une évaluation médicale est recommandée.",
        "steps": [
          "Évaluer les liens hormonaux : Chez la femme, l'insomnie est fréquemment liée à la chute de progestérone en phase lutéale tardive, aux bouffées de chaleur de la ménopause ou à l'anxiété. Vous pouvez également remplir les questionnaires GAD-7 ou MRS.",
          "Thérapie comportementale et cognitive de l'insomnie (TCC-I) : La référence clinique pour restaurer une bonne architecture du sommeil sans dépendance médicamenteuse.",
          "Bilan médical : Discutez avec votre médecin d'un dosage de la ferritine et du magnésium, ainsi que de la recherche d'une apnée du sommeil."
        ]
      },
      {
        "cls": "high",
        "title": "Insomnie clinique sévère",
        "lead": "Ces perturbations sévères du sommeil pèsent lourdement sur votre santé physique et mentale, nécessitant une prise en charge médicale directe.",
        "steps": [
          "Consulter un spécialiste : Prenez rendez-vous avec un médecin spécialiste du sommeil ou un psychiatre.",
          "Éviter l'automédication : L'usage non encadré de sédatifs en vente libre altère le sommeil profond et paradoxal réparateur.",
          "Contrôle des stimuli : Notez vos préoccupations par écrit avant de vous coucher pour limiter les ruminations nocturnes."
        ]
      }
    ],
    "flaggedHeading": "",
    "stepsHeading": "Prochaines étapes recommandées :"
  },
  "psst": {
    "branches": [
      {
        "cls": "high",
        "title": "Profil compatible avec un trouble dysphorique prémenstruel (TDPM)",
        "lead": "Vos symptômes rapportés sont sévères et entraînent un retentissement fonctionnel majeur durant la phase lutéale prémenstruelle. Le TDPM est une affection neurobiologique reconnue qui répond aux traitements médicaux.",
        "steps": [
          "Suivi quotidien : Remplissez le formulaire quotidien DRSP dans Dashtaan pendant au moins 2 cycles consécutifs. Le diagnostic de TDPM repose sur des relevés quotidiens et prospectifs, à partir desquels Dashtaan résume le schéma prémenstruel pour votre médecin.",
          "Consultation spécialisée : Échangez sur ces résultats avec un gynécologue ou un psychiatre. Les traitements de première intention comprennent les ISRS (en continu ou seulement en deuxième partie de cycle) ou une régulation hormonale ciblée.",
          "Hygiène de vie : Réduisez la caféine, les sucres raffinés et le sel durant la semaine prémenstruelle, associés au magnésium et à la vitamine B6 sous contrôle médical (pas plus de 100 mg de vitamine B6 par jour ; des doses élevées prolongées peuvent abîmer les nerfs)."
        ]
      },
      {
        "cls": "moderate",
        "title": "Syndrome prémenstruel (SPM) modéré à sévère",
        "lead": "Vos symptômes physiques et émotionnels durant la phase prémenstruelle sont marqués et interfèrent nettement avec votre quotidien.",
        "steps": [
          "Ajustements nutritionnels : Privilégiez les glucides complexes pour stabiliser la glycémie pendant la phase lutéale.",
          "Complémentation : Des études cliniques soutiennent l'apport quotidien de calcium (1000 à 1200 mg) et de vitamine B6 (pas plus de 100 mg par jour) pour atténuer la sévérité des symptômes du SPM.",
          "Avis médical : Si les symptômes s'accentuent ou gênent vos activités professionnelles, consultez votre gynécologue."
        ]
      },
      {
        "cls": "low",
        "title": "Symptômes prémenstruels légers ou sans retentissement clinique",
        "lead": "Vos variations prémenstruelles s'inscrivent dans les limites physiologiques habituelles sans causer de perturbation majeure.",
        "steps": [
          "Autosoins de routine : Favorisez un sommeil régulier, une bonne hydratation et une activité physique modérée en fin de phase lutéale."
        ]
      }
    ],
    "flaggedHeading": "",
    "stepsHeading": "Prochaines étapes recommandées :"
  },
  "cervical": {
    "chain": [
      {
        "cls": "low",
        "msg": "Ayant eu une hystérectomie totale avec ablation du col de l'utérus pour une pathologie bénigne, le dépistage cervical de routine n'est généralement plus nécessaire. Signalez tout nouveau symptôme à votre médecin."
      },
      {
        "cls": null,
        "msg": "Le dépistage du cancer du col de l'utérus est généralement indiqué uniquement chez les personnes ayant déjà eu des rapports sexuels. Commencez le dépistage dès le début de votre vie sexuelle ou selon les recommandations médicales."
      },
      {
        "cls": "low",
        "msg": "Le dépistage cervical de routine est généralement différé jusqu'à 6 à 12 semaines après l'accouchement, sauf indication spécifique de votre obstétricien."
      },
      {
        "cls": null,
        "msg": "Le dépistage n'est pas recommandé avant l'âge de 21 ans, quels que soient les antécédents de rapports sexuels."
      },
      {
        "cls": null,
        "msg": "Les personnes immunodéprimées nécessitent un dépistage cervical plus précoce et plus fréquent. Consultez votre médecin pour définir un protocole personnalisé."
      },
      {
        "cls": null,
        "msg": "Poursuivez le dépistage habituel jusqu’à 65 ans. Après 65 ans, si vos tests précédents étaient normaux (par exemple trois frottis négatifs d’affilée), le dépistage peut généralement s’arrêter ; décidez-en avec votre médecin."
      },
      {
        "cls": null,
        "msg": "Les recommandations préconisent un examen cytologique (frottis) tous les 3 ans pour les femmes âgées de 21 à 29 ans."
      },
      {
        "cls": null,
        "msg": "Selon votre âge et la date de votre dernier dépistage, il est probable qu'un frottis ou un test HPV soit nécessaire. Prenez rendez-vous avec votre professionnel de santé."
      },
      {
        "cls": null,
        "msg": "Votre dépistage du col de l'utérus semble à jour. Vérifiez la date de votre prochain contrôle recommandé auprès de votre médecin."
      }
    ],
    "bandLabel": "Aucun dépistage immédiat requis"
  }
};

export const YESNO_SCALE = [
  "Oui",
  "Non"
];

export const YESNO_RESULT = {
  "iof": {
    "shape": "anyYes",
    "emptyMsg": "Vous n'avez signalé aucun facteur de risque clinique majeur d'ostéoporose. Continuez à préserver votre capital osseux grâce à une alimentation équilibrée et une activité physique régulière avec mise en charge.",
    "flaggedMsg": "Selon les recommandations de l'IOF, répondre « Oui » ne signifie pas que vous souffrez d'ostéoporose : cela met en lumière des facteurs de risque cliniques qu'il est pertinent de discuter avec votre médecin afin de déterminer si une ostéodensitométrie (DEXA) est indiquée."
  },
  "breast": {
    "shape": "anyYes",
    "overrideNote": "Si vous présentez l'un de ces signes d'alerte, quel qu'en soit le nombre, prenez rapidement rendez-vous pour un examen clinique en présentiel avec un médecin. La majorité des anomalies mammaires sont bénignes, mais une évaluation médicale reste indispensable.",
    "emptyBandLabel": "Aucun signe d'alerte signalé",
    "emptyMsg": "Aucun signe d'alerte immédiat n'a été signalé. Poursuivez votre auto-surveillance mammaire mensuelle de routine, idéalement 3 à 5 jours après la fin de vos règles."
  },
  "cvd": {
    "shape": "countBands",
    "bands": [
      {
        "max": 1,
        "cls": "low",
        "msg": "Votre profil actuel indique des facteurs de risque minimes. Des contrôles périodiques de routine de votre tension artérielle et de votre bilan lipidique restent recommandés."
      },
      {
        "max": 3,
        "cls": "moderate",
        "msg": "Vous présentez plusieurs facteurs de risque. Il est conseillé de faire évaluer formellement votre tension artérielle, votre bilan lipidique et votre glycémie par un médecin."
      },
      {
        "max": 99,
        "cls": "high",
        "msg": "Plusieurs facteurs de risque cardiovasculaire ont été identifiés. Prenez rendez-vous avec votre professionnel de santé pour un bilan cardiovasculaire complet."
      }
    ],
    "extra": ""
  }
};

export const SCREENING_CARDS = {
  "phq9": {
    "title": "Dépistage de la dépression (PHQ-9)",
    "desc": "9 questions brèves pour évaluer l'humeur et l'anhédonie au cours des 2 dernières semaines."
  },
  "gad7": {
    "title": "Dépistage de l'anxiété (GAD-7)",
    "desc": "7 questions brèves pour évaluer l'inquiétude généralisée et la tension somatique."
  },
  "iof": {
    "title": "Risque d'ostéoporose (IOF)",
    "desc": "18 questions par oui/non de la Fondation Internationale de l'Ostéoporose."
  },
  "cvd": {
    "title": "Liste des facteurs de risque cardiovasculaire",
    "desc": "Évaluation de la tension artérielle, du tabagisme, du diabète et des antécédents familiaux."
  },
  "perinatal": {
    "title": "Santé mentale post-partum",
    "desc": "Évaluation post-partum combinée de la dépression (Whooley) et de l'anxiété (GAD-2)."
  },
  "thyroid": {
    "title": "Liste des symptômes thyroïdiens",
    "desc": "Reconnaissance des tableaux cliniques d'hypothyroïdie ou d'hyperthyroïdie."
  },
  "breast": {
    "title": "Signes d'alerte mammaires",
    "desc": "Liste des signes d'alerte au niveau des seins nécessitant un examen médical présentiel."
  },
  "uterine": {
    "title": "Santé utérine et risque de saignement",
    "desc": "Anomalies de saignements et facteurs de risque de cancer de l'endomètre."
  },
  "cervical": {
    "title": "Guide de dépistage frottis / test HPV",
    "desc": "Détermination des intervalles de dépistage selon l'âge, les antécédents et les recommandations."
  },
  "findrisc": {
    "title": "Risque de diabète de type 2 (FINDRISC)",
    "desc": "Évaluation validée non invasive du risque de développer un diabète de type 2 sur 10 ans."
  },
  "padfinder": {
    "title": "Guide de choix des protections périodiques",
    "desc": "6 questions pour évaluer votre flux, la sensibilité de votre peau et la coupe de vos sous-vêtements."
  },
  "psst": {
    "title": "Symptômes prémenstruels (PSST)",
    "desc": "19 questions évaluant le SPM modéré à sévère et le trouble dysphorique prémenstruel."
  },
  "hmb": {
    "title": "Saignements menstruels abondants (HMB)",
    "desc": "6 questions cliniques pour évaluer un flux excessif et le risque d'anémie."
  },
  "mrs": {
    "title": "Échelle d'évaluation de la ménopause (MRS)",
    "desc": "11 items mesurant la transition somatique, psychologique et urogénitale."
  },
  "endo": {
    "title": "Douleurs pelviennes et endométriose (4D)",
    "desc": "6 questions pour le triage des douleurs cycliques, de la dyspareunie et de la dyschésie."
  },
  "isi": {
    "title": "Index de sévérité de l'insomnie (ISI)",
    "desc": "7 questions pour évaluer l'endormissement, la continuité du sommeil et la gêne diurne."
  },
  "threeiq": {
    "title": "Triage de l'incontinence urinaire (3IQ)",
    "desc": "3 questions pour différencier l'incontinence d'effort, par impériosité et mixte."
  }
};

export const SCREENING_TOOLS = {
  "psst": {
    "eyebrow": "Syndrome prémenstruel et TDPM",
    "title": "Outil de dépistage des symptômes prémenstruels (PSST)",
    "lead": "Ressentez-vous ces symptômes dans les jours précédant vos règles (phase lutéale), avec une disparition rapide après le début des saignements ? Évaluez leur sévérité au cours de vos cycles récents.",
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
      "Anxiété, tension nerveuse, appréhension ou sensation d'être à bout",
      "Envie de pleurer, sautes d'humeur soudaines ou sensibilité accrue au rejet",
      "Colère persistante, irritabilité ou conflits interpersonnels fréquents",
      "Baisse d'intérêt pour les activités professionnelles ou scolaires",
      "Baisse d'intérêt pour les responsabilités ménagères",
      "Baisse d'intérêt pour les activités sociales et les relations",
      "Difficultés de concentration ou sensation de ralentissement mental",
      "Fatigue, manque d'énergie ou baisse de tonus",
      "Modifications de l'appétit, hyperphagie ou fringales spécifiques",
      "Insomnie ou sommeil perturbé",
      "Hypersomnie ou besoin excessif de dormir",
      "Sentiment d'être dépassée ou incapable de faire face",
      "Symptômes physiques (tension mammaire, maux de tête, douleurs musculaires/articulaires, gonflements ou prise de poids)",
      "Ces symptômes nuisent-ils à votre productivité professionnelle ou scolaire ?",
      "Ces symptômes provoquent-ils des conflits avec vos collègues ou camarades ?",
      "Ces symptômes entraînent-ils des tensions avec votre partenaire ou votre famille ?",
      "Ces symptômes limitent-ils vos loisirs ou vos activités sociales ?",
      "Ces symptômes perturbent-ils les tâches ou responsabilités ménagères ?"
    ]
  },
  "mrs": {
    "eyebrow": "Évaluation de la périménopause et de la ménopause",
    "title": "Échelle d'évaluation de la ménopause (MRS)",
    "lead": "Au cours du mois écoulé, dans quelle mesure avez-vous été gênée par chacun des symptômes suivants ? Cette échelle internationale validée mesure la sévérité sur trois domaines cliniques.",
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
      "Troubles du sommeil (difficultés d'endormissement, réveils nocturnes ou réveil précoce)",
      "Douleurs musculaires et articulaires (courbatures, raideurs articulaires)",
      "Humeur dépressive (moral bas, tristesse, manque d'entrain ou larmes faciles)",
      "Irritabilité (nervosité, agressivité ou impatience)",
      "Anxiété (angoisse intérieure, sensation de panique ou inquiétude inexpliquée)",
      "Épuisement physique et mental (baisse de rendement, trous de mémoire, manque de concentration)",
      "Troubles sexuels (changement du désir, baisse de satisfaction ou douleurs lors des rapports)",
      "Troubles vésicaux (mictions plus fréquentes, impériosités ou fuites urinaires à la toux/à l'éternuement)",
      "Sécheresse vaginale, brûlures ou irritations locales"
    ]
  },
  "phq9": {
    "eyebrow": "Dépistage de la dépression",
    "title": "Questionnaire sur la santé du patient (PHQ-9)",
    "lead": "Au cours des 2 dernières semaines, à quelle fréquence avez-vous été gênée par les problèmes suivants ?",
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
      "Peu d'intérêt ou de plaisir à faire les choses",
      "Sentiment de tristesse, d'abattement ou de désespoir",
      "Difficultés à s'endormir ou à rester endormie, ou au contraire trop dormir",
      "Sentiment de fatigue ou manque d'énergie",
      "Perte d'appétit ou alimentation excessive",
      "Mauvaise opinion de vous-même — sentiment d'être une ratée, d'avoir déçu votre famille ou vous-même",
      "Difficultés de concentration, par exemple pour lire le journal ou regarder la télévision",
      "Ralentissement des mouvements ou de la parole au point que d'autres aient pu le remarquer, ou au contraire agitation vous faisant bouger beaucoup plus que d'habitude",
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
    "eyebrow": "Dépistage de l'anxiété",
    "title": "Échelle du trouble anxieux généralisé (GAD-7)",
    "lead": "Au cours des 2 dernières semaines, à quelle fréquence avez-vous été gênée par les problèmes suivants ?",
    "type": "likert4",
    "options": [
      "Jamais",
      "Plusieurs jours",
      "Plus de la moitié du temps",
      "Presque tous les jours"
    ],
    "max": 21,
    "cutoff": 10,
    "questions": [
      "Se sentir nerveuse, anxieuse ou à cran",
      "Ne pas pouvoir s'empêcher de s'inquiéter ou ne pas arriver à contrôler ses inquiétudes",
      "Trop s'inquiéter pour différentes choses",
      "Avoir du mal à se détendre",
      "Être si agitée qu'il est difficile de rester assise tranquillement",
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
    "eyebrow": "Évaluation des pertes sanguines menstruelles",
    "title": "Dépistage des saignements menstruels abondants (HMB)",
    "lead": "Des saignements menstruels qui perturbent la vie quotidienne ou entraînent une fatigue intense ne sont pas normaux. Ces 6 questions (fondées sur les recommandations de l'ACOG et du CDC) permettent d'évaluer si vos pertes sanguines justifient une consultation médicale.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Volume et durée des saignements"
      },
      {
        "at": 4,
        "title": "Impact quotidien et signes d'anémie"
      }
    ],
    "questions": [
      "Pendant vos jours les plus abondants, devez-vous changer de serviette ou de tampon toutes les 1 à 2 heures parce qu'il est complètement imbibé ?",
      "Utilisez-vous une double protection (ex. tampon et serviette en même temps) ou vous réveillez-vous la nuit pour changer de protection afin d'éviter les fuites ?",
      "Expulsez-vous des caillots sanguins volumineux (de plus de 2,5 cm ou de la taille d'une pièce de monnaie) ?",
      "Vos règles durent-elles habituellement plus de 7 jours ?",
      "Vos règles vous empêchent-elles de travailler, de faire du sport ou d'avoir vos activités sociales habituelles ?",
      "Ressentez-vous une fatigue intense, des vertiges, une faiblesse physique, une pâleur ou un essoufflement au moindre effort pendant ou après vos règles ?"
    ]
  },
  "iof": {
    "eyebrow": "Évaluation du risque d'ostéoporose",
    "title": "Test du risque d'ostéoporose en 1 minute (IOF)",
    "lead": "18 questions par oui/non élaborées par la Fondation Internationale de l'Ostéoporose (IOF). Répondre « Oui » ne signifie pas que vous souffrez d'ostéoporose, mais met en évidence des facteurs de risque pertinents à discuter avec votre médecin.",
    "type": "yesno",
    "questions": [
      "L'un de vos parents a-t-il reçu un diagnostic d'ostéoporose ou s'est-il fracturé un os après une chute banale (de sa hauteur ou moins) ?",
      "L'un de vos parents avait-il une courbure prononcée du haut du dos (« bosse de veuve ») ?",
      "Avez-vous 40 ans ou plus ?",
      "Vous êtes-vous déjà fracturé un os à l'âge adulte après une chute sans gravité ?",
      "Chutez-vous fréquemment (plus d'une fois au cours de l'année passée) ou craignez-vous de tomber en raison d'une fragilité physique ?",
      "Après l'âge de 40 ans, avez-vous perdu plus de 3 cm de taille ?",
      "Présentez-vous une insuffisance pondérale (indice de masse corporelle / IMC inférieur à 19 kg/m²) ?",
      "Avez-vous déjà pris des corticoïdes par voie orale (comme la prednisone ou la cortisone) pendant plus de 3 mois consécutifs ?",
      "Avez-vous déjà reçu un diagnostic de polyarthrite rhumatoïde ?",
      "Avez-vous déjà reçu un diagnostic d'hyperactivité de la glande thyroïde (hyperthyroïdie) ou des parathyroïdes (hyperparathyroïdie) ?",
      "Si vous avez 45 ans ou plus : Votre ménopause est-elle survenue avant l'âge de 45 ans ?",
      "Vos règles se sont-elles déjà interrompues pendant 12 mois consécutifs (en dehors d'une grossesse, de la ménopause ou d'une hystérectomie) ?",
      "Avez-vous eu une ablation chirurgicale des ovaires avant l'âge de 50 ans sans traitement hormonal substitutif (THS) ?",
      "Consommez-vous régulièrement de l'alcool au-delà de 2 verres standard par jour ?",
      "Fumez-vous actuellement, ou avez-vous déjà fumé des cigarettes ?",
      "Votre niveau d'activité physique quotidienne est-il inférieur à 30 minutes par jour (ménage, marche, course, jardinage) ?",
      "Évitez-vous les produits laitiers sans prendre de supplémentation en calcium ?",
      "Passez-vous moins de 10 minutes par jour en plein air sans prendre de supplémentation en vitamine D ?"
    ]
  },
  "cvd": {
    "eyebrow": "Évaluation du risque cardiovasculaire",
    "title": "Liste des facteurs de risque cardiovasculaire",
    "lead": "Fondé sur les principaux indicateurs cliniques établis par les recommandations de l'OMS. Cet outil fournit une synthèse qualitative de vos facteurs de risque à aborder avec votre médecin.",
    "type": "yesno",
    "questions": [
      "Avez-vous 40 ans ou plus ?",
      "Si vous avez mesuré votre tension artérielle, votre pression systolique a-t-elle dépassé 140 mmHg ?",
      "Fumez-vous actuellement, ou avez-vous arrêté depuis moins d'un an ?",
      "Avez-vous du diabète, ou un médecin vous a-t-il indiqué que votre glycémie était élevée ?",
      "Un parent ou un membre de votre fratrie a-t-il eu une maladie cardiaque précoce ou un AVC (avant 55 ans chez un homme, avant 65 ans chez une femme) ?",
      "Présentez-vous un surpoids ou une obésité ?",
      "Avez-vous moins de 30 minutes d'activité physique par jour ?",
      "Votre ménopause est-elle survenue prématurément (avant 45 ans), ou avez-vous subi une ablation chirurgicale des ovaires ?"
    ]
  },
  "perinatal": {
    "eyebrow": "Santé mentale périnatale et post-partum",
    "title": "Dépression et anxiété post-partum (Whooley + GAD-2)",
    "lead": "Outil de dépistage combiné évaluant les symptômes dépressifs post-partum (questions de Whooley) et l'anxiété (GAD-2), selon les recommandations cliniques du NICE britannique.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Dépistage de la dépression (Questions de Whooley)"
      },
      {
        "at": 3,
        "title": "Dépistage de l'anxiété (GAD-2)"
      }
    ],
    "questions": [
      "Au cours du mois écoulé, avez-vous souvent été gênée par un sentiment de tristesse, de déprime ou de désespoir ?",
      "Au cours du mois écoulé, avez-vous souvent été gênée par un manque d'intérêt ou de plaisir à faire les choses ?",
      "Si vous avez répondu « Oui » à l'une des deux questions précédentes : S'agit-il d'une difficulté pour laquelle vous ressentez le besoin ou le souhait d'être aidée ?",
      {
        "text": "Au cours des 2 dernières semaines, à quelle fréquence vous êtes-vous sentie nerveuse, anxieuse ou à cran ?",
        "options": [
          "Jamais",
          "Plusieurs jours",
          "Plus de la moitié du temps",
          "Presque tous les jours"
        ]
      },
      {
        "text": "Au cours des 2 dernières semaines, à quelle fréquence avez-vous été incapable de cesser de vous inquiéter ou de contrôler vos soucis ?",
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
    "eyebrow": "Profil des symptômes thyroïdiens",
    "title": "Liste de contrôle des symptômes thyroïdiens",
    "lead": "Permet d'identifier si vos symptômes correspondent plutôt à un tableau clinique d'hypothyroïdie ou d'hyperthyroïdie afin d'orienter vos échanges avec votre médecin.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Profil de symptômes d'hypothyroïdie (sous-activité)"
      },
      {
        "at": 8,
        "title": "Profil de symptômes d'hyperthyroïdie (suractivité)"
      }
    ],
    "questions": [
      {
        "text": "Ressentez-vous une fatigue persistante, inexpliquée ou un manque constant d'énergie ?",
        "group": "hypo"
      },
      {
        "text": "Avez-vous pris du poids sans modification de votre alimentation ni de votre activité physique ?",
        "group": "hypo"
      },
      {
        "text": "Êtes-vous particulièrement sensible au froid par rapport à votre entourage ?",
        "group": "hypo"
      },
      {
        "text": "Avez-vous la peau anormalement sèche ou une chute de cheveux accentuée ?",
        "group": "hypo"
      },
      {
        "text": "Souffrez-vous d'une constipation persistante ?",
        "group": "hypo"
      },
      {
        "text": "Vos règles sont-elles devenues plus abondantes ou irrégulières ?",
        "group": "hypo"
      },
      {
        "text": "Éprouvez-vous une baisse de moral, un ralentissement intellectuel ou des troubles de mémoire ?",
        "group": "hypo"
      },
      {
        "text": "Votre voix est-elle devenue rauque ou remarquez-vous un gonflement à la base du cou ?",
        "group": "hypo"
      },
      {
        "text": "Avez-vous perdu du poids de manière inattendue sans suivre de régime ?",
        "group": "hyper"
      },
      {
        "text": "Ressentez-vous des palpitations ou un rythme cardiaque rapide au repos ?",
        "group": "hyper"
      },
      {
        "text": "Avez-vous des tremblements fins des mains ou des contractions musculaires involontaires ?",
        "group": "hyper"
      },
      {
        "text": "Vous sentez-vous inhabituellement nerveuse, irritable ou anxieuse ?",
        "group": "hyper"
      },
      {
        "text": "Supportez-vous mal la chaleur ou transpirez-vous de façon excessive ?",
        "group": "hyper"
      },
      {
        "text": "Vos règles sont-elles devenues nettement moins abondantes ou espacées ?",
        "group": "hyper"
      },
      {
        "text": "Avez-vous des difficultés chroniques à vous endormir ou à rester endormie ?",
        "group": "hyper"
      },
      {
        "text": "Remarquez-vous un gonflement visible du cou ou des yeux saillants (exophtalmie) ?",
        "group": "hyper"
      }
    ]
  },
  "breast": {
    "eyebrow": "Signes d'alerte mammaires",
    "title": "Liste des signes d'alerte au niveau des seins",
    "lead": "Passe en revue les modifications mammaires cliniques nécessitant un examen médical physique et rapide.",
    "type": "yesno",
    "questions": [
      "Avez-vous remarqué une nouvelle grosseur, une boule ou un épaississement dans un sein ou sous l'aisselle ?",
      "Avez-vous constaté un changement notable de taille ou de forme de l'un de vos seins ?",
      "Avez-vous remarqué un plissement, une fossette ou un aspect en « peau d'orange » sur la peau de votre sein ?",
      "Votre mamelon s'est-il récemment rétracté vers l'intérieur (invaginé) ou a-t-il changé d'orientation ?",
      "Avez-vous un écoulement spontané (sanglant, clair ou ambré) provenant d'un seul mamelon sans pression ?",
      "Présentez-vous une rougeur persistante, une éruption ou une desquamation de la peau du sein ou de l'aréole qui ne guérit pas ?",
      "Ressentez-vous une douleur persistante et localisée en un point précis du sein qui ne varie pas avec votre cycle menstruel ?"
    ]
  },
  "uterine": {
    "eyebrow": "Santé utérine et risque de saignement",
    "title": "Saignements utérins anormaux et facteurs de risque",
    "lead": "Distingue les saignements post-ménopausiques des saignements intermenstruels et évalue les facteurs de risque endométriaux.",
    "type": "yesno",
    "questions": [
      {
        "text": "Si vous êtes ménopausée (absence de règles depuis 12 mois ou plus) : Avez-vous eu des saignements ou des traces de sang (spotting), même quelques gouttes ?",
        "group": "override_menopause"
      },
      {
        "text": "Si vous n'êtes pas ménopausée : Avez-vous constaté des saignements ou du spotting récurrents entre vos règles habituelles ?",
        "group": "override_intermenstrual"
      },
      {
        "text": "Présentez-vous un surpoids ou une obésité ?",
        "group": "risk"
      },
      {
        "text": "Avez-vous du diabète ?",
        "group": "risk"
      },
      {
        "text": "Avez-vous un syndrome des ovaires polykystiques (SOPK) ?",
        "group": "risk"
      },
      {
        "text": "N'avez-vous jamais accouché ?",
        "group": "risk"
      },
      {
        "text": "Prenez-vous actuellement ou avez-vous pris du tamoxifène ?",
        "group": "risk"
      },
      {
        "text": "Avez-vous des antécédents familiaux de cancer de l'utérus ou colorectal (syndrome de Lynch) ?",
        "group": "risk"
      }
    ]
  },
  "cervical": {
    "eyebrow": "Dépistage du cancer du col de l'utérus",
    "title": "Guide de planification du frottis et test HPV",
    "lead": "Détermine votre intervalle de dépistage recommandé selon votre âge, vos antécédents sexuels, une éventuelle grossesse, une hystérectomie et les recommandations internationales.",
    "type": "custom",
    "questions": [
      {
        "text": "Quel est votre âge ?",
        "options": [
          "Moins de 21 ans",
          "De 21 à 29 ans",
          "De 30 à 59 ans",
          "60 ans ou plus"
        ]
      },
      {
        "text": "Êtes-vous mariée ou avez-vous déjà eu des rapports sexuels ?",
        "options": [
          "Oui",
          "Non"
        ]
      },
      {
        "text": "Avez-vous subi une hystérectomie totale (ablation complète de l'utérus et du col) pour une affection non cancéreuse ?",
        "options": [
          "Oui",
          "Non"
        ]
      },
      {
        "text": "Êtes-vous actuellement enceinte ?",
        "options": [
          "Oui",
          "Non"
        ]
      },
      {
        "text": "À quand remonte votre dernier frottis ou test HPV ?",
        "options": [
          "Jamais réalisé",
          "Il y a moins d'un an",
          "Il y a 1 à 3 ans",
          "Il y a plus de 3 ans"
        ]
      },
      {
        "text": "Avez-vous un système immunitaire affaibli (séropositivité VIH, greffe d'organe ou traitement immunosuppresseur) ?",
        "options": [
          "Oui",
          "Non"
        ]
      }
    ]
  },
  "endo": {
    "eyebrow": "Triage des douleurs pelviennes chroniques",
    "title": "Évaluation des douleurs pelviennes et de l'endométriose (4D)",
    "lead": "« Des règles très douloureuses ne sont pas normales. » Ces 6 questions évaluent les 4 tableaux classiques de douleur (les 4D : Dysménorrhée, Dyspareunie, Dyschésie, Dysurie) pour déterminer si une consultation spécialisée s'impose.",
    "type": "yesno",
    "sections": [
      {
        "at": 0,
        "title": "Profils de douleurs liées au cycle"
      },
      {
        "at": 4,
        "title": "Douleurs persistantes et symptômes gastro-intestinaux"
      }
    ],
    "questions": [
      "Vos douleurs menstruelles sont-elles si intenses que les antalgiques habituels ne suffisent pas à les calmer, vous obligeant à vous absenter du travail, des cours ou de vos activités quotidiennes ?",
      "Ressentez-vous une douleur profonde, lancinante ou vive dans le bassin ou le bas-ventre pendant ou après un rapport sexuel ?",
      "Pendant vos règles, ressentez-vous des douleurs vives, des élancements rectaux ou des efforts douloureux lors de la défécation ?",
      "Pendant vos règles, ressentez-vous des brûlures, des spasmes de la vessie ou une pesanteur pelvienne en urinant (sans infection urinaire décelée) ?",
      "En dehors de vos règles, ressentez-vous une douleur pelvienne chronique, un tiraillement dans l'aine ou une lourdeur du bas-ventre durant depuis plus de 6 mois ?",
      "Présentez-vous un ballonnement abdominal soudain et marqué pendant vos règles (« Endo Belly »), des nausées, ou une alternance diarrhée/constipation cyclique ?"
    ]
  },
  "isi": {
    "eyebrow": "Évaluation de la qualité du sommeil",
    "title": "Index de sévérité de l'insomnie (ISI)",
    "lead": "Évaluez votre sommeil au cours des 2 dernières semaines. Les variations hormonales, le stress et l'hygiène de vie influent directement sur ce score.",
    "type": "custom",
    "max": 28,
    "questions": [
      {
        "text": "Difficulté d'endormissement :",
        "options": [
          "Aucune",
          "Légère",
          "Modérée",
          "Sévère",
          "Très sévère"
        ]
      },
      {
        "text": "Difficulté à maintenir le sommeil (réveils en milieu de nuit) :",
        "options": [
          "Aucune",
          "Légère",
          "Modérée",
          "Sévère",
          "Très sévère"
        ]
      },
      {
        "text": "Problème de réveil trop précoce le matin (incapacité à se rendormir) :",
        "options": [
          "Aucun",
          "Léger",
          "Modéré",
          "Sévère",
          "Très sévère"
        ]
      },
      {
        "text": "À quel point êtes-vous satisfaite ou insatisfaite de votre sommeil actuel ?",
        "options": [
          "Très satisfaite",
          "Satisfaite",
          "Neutre / Modérément insatisfaite",
          "Très insatisfaite",
          "Totalement insatisfaite"
        ]
      },
      {
        "text": "À quel point pensez-vous que vos difficultés de sommeil sont perceptibles par votre entourage quant à l'altération de votre qualité de vie ?",
        "options": [
          "Pas du tout",
          "Un peu",
          "Moyennement",
          "Beaucoup",
          "Énormément"
        ]
      },
      {
        "text": "À quel point vos difficultés actuelles de sommeil vous inquiètent-elles ou vous perturbent-elles ?",
        "options": [
          "Pas du tout",
          "Un peu",
          "Moyennement",
          "Beaucoup",
          "Énormément"
        ]
      },
      {
        "text": "Dans quelle mesure vos difficultés de sommeil perturbent-elles votre fonctionnement quotidien (fatigue, concentration, humeur) ?",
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
    "eyebrow": "Santé vésicale et du plancher pelvien",
    "title": "Questionnaire de diagnostic de l'incontinence (3IQ)",
    "lead": "Les fuites urinaires involontaires sont fréquentes, très bien prises en charge, et vous n'avez pas à les tolérer. Ces 3 questions permettent de distinguer le type clinique d'incontinence.",
    "type": "custom",
    "questions": [
      {
        "text": "Au cours des 3 derniers mois, avez-vous constaté des pertes ou fuites involontaires d'urine (même quelques gouttes) ?",
        "options": [
          "Oui",
          "Non"
        ]
      },
      {
        "text": "Dans quelles situations ces fuites surviennent-elles généralement ?",
        "options": [
          "En toussant, éternuant, riant, sautant, faisant du sport ou soulevant une charge",
          "Lors d'une envie soudaine et impérieuse d'uriner avant d'avoir pu atteindre les toilettes",
          "Dans les deux situations (à l'effort physique comme en cas d'urgence soudaine)",
          "Sans relation évidente avec l'effort ou l'urgence (ex. de manière continue ou pendant le sommeil)"
        ]
      },
      {
        "text": "La plupart du temps, dans quelle situation les fuites surviennent-elles le plus souvent ?",
        "options": [
          "Surtout lors d'un effort physique, de toux, d'éternuement, de rire ou de changement de position",
          "Surtout lors d'une envie pressante et incontrôlable d'uriner",
          "Autant dans les deux situations",
          "Aucune des situations ci-dessus / profil différent"
        ]
      }
    ]
  },
  "findrisc": {
    "eyebrow": "Risque de diabète de type 2",
    "title": "Évaluation du risque de diabète FINDRISC",
    "lead": "Le score finlandais validé de risque de diabète permettant d'estimer de façon non invasive votre probabilité de développer un diabète de type 2 sur 10 ans.",
    "type": "weighted",
    "max": 26,
    "questions": [
      {
        "text": "Quel est votre âge ?",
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
        "text": "Quel est votre indice de masse corporelle (IMC) ?",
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
        "text": "Quel est votre tour de taille (mesuré au niveau du nombril) ?",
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
        "text": "Pratiquez-vous au moins 30 minutes d'activité physique quotidienne ?",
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
        "text": "Consommez-vous des légumes ou des fruits tous les jours ?",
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
        "text": "Avez-vous déjà pris régulièrement un traitement contre l'hypertension artérielle ?",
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
        "text": "A-t-on déjà constaté chez vous une glycémie élevée (ex. lors d'un bilan de santé ou pendant une grossesse) ?",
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
        "text": "Un membre de votre famille proche ou élargie a-t-il reçu un diagnostic de diabète ?",
        "options": [
          {
            "label": "Non",
            "points": 0
          },
          {
            "label": "Oui : grand-parent, tante, oncle ou cousin germain",
            "points": 3
          },
          {
            "label": "Oui : parent, frère/sœur ou enfant",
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
        "msg": "Votre risque estimé sur 10 ans est faible (1 personne sur 100). Maintenez un mode de vie équilibré."
      },
      {
        "max": 11,
        "label": "Légèrement élevé",
        "cls": "mild",
        "msg": "Votre risque est légèrement accru (1 personne sur 25). Un contrôle périodique de votre glycémie à jeun est conseillé."
      },
      {
        "max": 14,
        "label": "Modéré",
        "cls": "moderate",
        "msg": "Votre risque est modéré (1 personne sur 6). Nous vous recommandons de discuter d'un dépistage par glycémie à jeun ou dosage de l'HbA1c avec votre médecin."
      },
      {
        "max": 20,
        "label": "Élevé",
        "cls": "high",
        "msg": "Votre risque est élevé (1 personne sur 3). Consultez votre médecin pour réaliser un bilan glycémique formel et recevoir des conseils préventifs sur votre mode de vie."
      },
      {
        "max": 26,
        "label": "Très élevé",
        "cls": "high",
        "msg": "Votre risque est très élevé (1 personne sur 2). Prenez rapidement rendez-vous avec votre professionnel de santé pour un bilan diagnostique (glycémie à jeun ou HbA1c)."
      }
    ]
  }
};
