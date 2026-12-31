import type { LegalDocs } from "./types";

/** PROJETS à faire relire par un juriste. Voir en.ts pour les règles de rédaction. */
export const fr: LegalDocs = {
  about: {
    title: "À propos de Shomerr",
    intro:
      "Shomerr est une plateforme de streaming chrétienne : films, séries, dessins animés et musique de louange d’Afrique et du monde entier.",
    sections: [
      {
        h: "Ce que nous faisons",
        p: [
          "Nous réunissons des contenus qui édifient la foi et que les familles peuvent regarder sereinement, sur téléphone, tablette ou ordinateur.",
          "Les droits de chaque titre doivent être vérifiés avant sa publication, et les titres pour enfants passent un contrôle de sécurité distinct.",
        ],
      },
      {
        h: "Le nom",
        p: [
          "« Shomer » est un mot hébreu qui désigne un gardien ou une sentinelle. C’est le rôle que nous voulons jouer dans votre foyer.",
        ],
      },
      {
        h: "Qui exploite Shomerr",
        p: [
          "À compléter : dénomination légale, numéro d’immatriculation et adresse de l’exploitant.",
        ],
      },
    ],
  },
  contact: {
    title: "Contact",
    intro:
      "Le moyen le plus rapide de nous joindre est une demande d’assistance depuis votre compte.",
    sections: [
      {
        h: "Aide pour votre compte ou un titre",
        p: [
          "Connectez-vous, ouvrez Compte, puis Aide et assistance. Nous répondons sur cette page, où vous pouvez suivre l’échange.",
        ],
      },
      {
        h: "Signaler une publication ou un commentaire",
        p: [
          "Utilisez le menu à côté de la publication ou du commentaire et choisissez Signaler. C’est plus rapide que de nous écrire.",
        ],
      },
      {
        h: "Titulaires de droits",
        p: ["Consultez la page Droits et retrait pour savoir quoi envoyer."],
      },
      {
        h: "E-mail et adresse postale",
        p: ["À compléter : e-mail de contact public et adresse postale."],
      },
    ],
  },
  help: {
    title: "Aide",
    intro: "Des réponses courtes aux questions les plus fréquentes.",
    sections: [
      {
        h: "Je n’arrive pas à me connecter",
        li: [
          "Vérifiez l’orthographe de votre adresse e-mail.",
          "Utilisez « Mot de passe oublié » pour recevoir un code par e-mail. Regardez aussi dans les courriers indésirables.",
          "Les codes expirent. Demandez-en un nouveau si le vôtre ne fonctionne plus.",
        ],
      },
      {
        h: "Une vidéo ne démarre pas ou s’arrête",
        li: [
          "Vérifiez votre connexion, puis rechargez la page.",
          "Choisissez une qualité inférieure dans le lecteur si plusieurs sont proposées.",
          "Arrêtez la lecture sur les autres appareils : votre formule limite le nombre d’écrans simultanés.",
          "Certains titres ne sont disponibles que dans certains pays.",
        ],
      },
      {
        h: "Téléchargements",
        p: [
          "Les titres qui l’autorisent affichent un bouton de téléchargement. Les téléchargements sont réservés à un usage personnel et peuvent cesser de fonctionner à la fin de leur licence ou si un titre est retiré.",
        ],
      },
      {
        h: "Profils enfants",
        p: [
          "Créez un profil enfant dans Profils. Il n’affiche que les titres contrôlés pour les enfants, et il faut le code PIN parental pour en sortir.",
        ],
      },
      {
        h: "Supprimer mon compte ou obtenir mes données",
        p: [
          "Ouvrez Compte. Vous pouvez y télécharger vos données et demander la suppression. Elle a lieu après 30 jours et vous pouvez l’annuler jusque-là.",
        ],
      },
      {
        h: "Toujours bloqué ?",
        p: [
          "Ouvrez Compte, puis Aide et assistance, et dites-nous ce qui s’est passé, sur quel appareil et à quelle heure.",
        ],
      },
    ],
  },
  terms: {
    title: "Conditions d’utilisation",
    intro:
      "Ces conditions expliquent ce que vous pouvez attendre de Shomerr et ce que nous vous demandons.",
    sections: [
      {
        h: "1. Qui nous sommes",
        p: [
          "À compléter : dénomination légale, adresse et immatriculation de l’exploitant qui fournit Shomerr.",
        ],
      },
      {
        h: "2. Votre compte",
        li: [
          "Indiquez une adresse e-mail valide et gardez votre mot de passe pour vous.",
          "Vous êtes responsable de ce qui se passe sur votre compte, y compris sur ses profils.",
          "Les enfants n’utilisent Shomerr qu’avec un profil enfant créé par un parent ou un tuteur.",
          "Prévenez-nous immédiatement si vous pensez que quelqu’un d’autre utilise votre compte.",
        ],
      },
      {
        h: "3. Regarder",
        li: [
          "Les titres sont destinés à un usage privé et personnel. Une projection publique, par exemple lors d’un culte, exige une autorisation distincte.",
          "Il est interdit de copier, remettre en ligne, vendre ou partager les titres, ou de contourner les limites d’accès et les protections.",
          "Les titres peuvent varier selon le pays et être retirés à la fin des droits.",
          "Votre formule fixe le nombre d’écrans simultanés et ce qui peut être téléchargé.",
        ],
      },
      {
        h: "4. Formules et paiement",
        p: [
          "Le prix, la devise et la durée sont affichés avant le paiement. Une formule payée par Mobile Money couvre une seule période et ne se renouvelle pas d’elle-même ; nous vous prévenons avant la fin.",
          "Les locations, achats, bons et cadeaux suivent les conditions affichées au moment de l’achat ou de l’utilisation.",
          "Les remboursements relèvent de la Politique de remboursement.",
        ],
      },
      {
        h: "5. Ce que vous publiez",
        p: [
          "Vous gardez les droits sur vos commentaires et publications et nous autorisez à les afficher sur Shomerr.",
          "Ils doivent respecter les Règles de la communauté. Nous pouvons masquer ou retirer un contenu et limiter les comptes qui les enfreignent.",
        ],
      },
      {
        h: "6. Disponibilité",
        p: [
          "Nous faisons le nécessaire pour que Shomerr fonctionne, sans pouvoir garantir l’absence d’interruption. Rien dans ces conditions ne limite les droits auxquels la loi de votre pays ne permet pas de renoncer.",
        ],
      },
      {
        h: "7. Fin",
        p: [
          "Vous pouvez supprimer votre compte à tout moment depuis Compte. Nous pouvons suspendre un compte qui enfreint gravement ou régulièrement ces conditions, en indiquant pourquoi, sauf si la loi l’interdit.",
        ],
      },
      {
        h: "8. Modifications et droit applicable",
        p: [
          "Nous annoncerons les changements importants avant leur application.",
          "À compléter : droit applicable, tribunaux et éventuel organisme de médiation.",
        ],
      },
    ],
  },
  privacy: {
    title: "Confidentialité",
    intro:
      "Cette page décrit les informations que Shomerr traite, pourquoi, et les choix dont vous disposez.",
    sections: [
      {
        h: "Qui est responsable",
        p: [
          "À compléter : dénomination légale, adresse et contact de l’exploitant pour la vie privée.",
        ],
      },
      {
        h: "Ce que nous conservons",
        li: [
          "Compte : adresse e-mail, forme protégée de votre mot de passe, langue, pays et fuseau horaire si vous les indiquez.",
          "Profils : nom, image choisie, réglage d’âge et préférences.",
          "Visionnage : ce que chaque profil a regardé et jusqu’où, listes, notes et abonnements. C’est ce qui fait fonctionner « Reprendre » et les recommandations.",
          "Appareils : type, nom, dernière utilisation et, si vous autorisez les notifications, une adresse de notification.",
          "Paiements : formule, montant, état et référence. Les secrets de carte ou de Mobile Money sont traités par le prestataire de paiement et ne sont pas stockés chez nous.",
          "Ce que vous écrivez : publications, commentaires, chat en direct, signalements et demandes d’assistance.",
          "Statistiques : pages ouvertes et titres cliqués, avec un numéro de navigateur aléatoire, un code pays et, si vous êtes connecté, votre compte. Ces statistiques ne contiennent pas votre adresse IP. Elles ne sont pas enregistrées sur les profils enfants, ni lorsque votre navigateur envoie « Do Not Track ».",
          "Recherches sans résultat, sans votre nom, pour améliorer le catalogue.",
        ],
      },
      {
        h: "Pourquoi nous les utilisons",
        li: [
          "Pour fournir le service demandé : connexion, lecture, téléchargements, paiements, assistance.",
          "Pour protéger les comptes et la communauté.",
          "Pour respecter les obligations comptables et légales.",
          "Pour comprendre ce qui est regardé et améliorer Shomerr.",
        ],
        p: [
          "À compléter après relecture juridique : la base légale de chaque finalité. Nous ne vendons pas de données personnelles et n’affichons pas de publicité.",
        ],
      },
      {
        h: "Qui les traite pour nous",
        li: [
          "Supabase : base de données et connexion, hébergées dans l’Union européenne (Francfort).",
          "Vercel : hébergement du site.",
          "Cloudflare : stockage et diffusion des vidéos.",
          "Resend : e-mails de service, comme les codes de connexion.",
          "Expo et le service de notification de votre téléphone, si vous autorisez les notifications dans l’application.",
          "Le prestataire de paiement affiché lors du paiement.",
        ],
      },
      {
        h: "Combien de temps",
        p: [
          "Nous conservons les informations du compte tant qu’il existe. Après une demande de suppression, vous avez 30 jours pour changer d’avis ; ensuite, le compte, les profils et l’historique sont supprimés. Les paiements restent pour la comptabilité, mais ne sont plus reliés à vous.",
        ],
      },
      {
        h: "Vos choix et vos droits",
        li: [
          "Voir et corriger vos informations, télécharger vos données et supprimer votre compte dans Compte.",
          "Masquer des éléments de votre historique, pour qu’ils n’influencent plus les recommandations.",
          "Désactiver les notifications à tout moment.",
          "Selon votre pays, vous pouvez aussi vous opposer à un usage, le limiter, ou saisir votre autorité de protection des données.",
        ],
      },
      {
        h: "Stockage dans le navigateur",
        p: [
          "Nous utilisons des cookies et le stockage du navigateur pour vous garder connecté, retenir votre profil, votre appareil, la langue et le thème, rendre des pages disponibles hors ligne et conserver le numéro aléatoire des statistiques. Il n’y a pas de cookies publicitaires.",
        ],
      },
    ],
  },
  "kids-privacy": {
    title: "Confidentialité des enfants",
    intro:
      "Les profils enfants montrent moins, collectent moins et laissent les parents aux commandes.",
    sections: [
      {
        h: "Créé par un parent",
        p: [
          "Seul le titulaire du compte peut créer un profil enfant, et il doit confirmer être le parent ou le tuteur légal. Les enfants n’ouvrent pas de compte eux-mêmes.",
        ],
      },
      {
        h: "Ce qu’un profil enfant conserve",
        p: [
          "Le nom que vous lui donnez (un surnom suffit), son image, son réglage d’âge et ce qui a été regardé, pour que l’enfant puisse reprendre un épisode.",
        ],
      },
      {
        h: "Ce que nous ne faisons pas",
        li: [
          "Aucune statistique de visite n’est enregistrée sur un profil enfant.",
          "Aucune publicité ni traceur publicitaire.",
          "Aucune notification promotionnelle.",
          "Aucune publication sur le mur, aucun commentaire et aucun chat en direct.",
        ],
      },
      {
        h: "Ce que les parents peuvent faire",
        li: [
          "Définir un code PIN nécessaire pour quitter l’espace enfants.",
          "Voir ce qui a été regardé et masquer des éléments de l’historique.",
          "Modifier ou supprimer le profil à tout moment, ce qui supprime aussi son historique.",
        ],
      },
      {
        h: "Questions",
        p: [
          "Écrivez-nous depuis Compte, puis Aide et assistance. À compléter : un contact direct pour les parents.",
        ],
      },
    ],
  },
  "content-policy": {
    title: "Politique de contenu",
    intro: "Ce que nous publions, et ce que nous refusons.",
    sections: [
      {
        h: "Ce qui a sa place sur Shomerr",
        p: [
          "Films, séries, documentaires, enseignements, musiques et programmes pour enfants chrétiens qui édifient la foi, l’espérance et la vie de famille.",
        ],
      },
      {
        h: "Ce que nous refusons",
        li: [
          "Les contenus dont les droits ne sont pas vérifiés.",
          "La haine ou le mépris envers une personne ou un groupe.",
          "Les contenus sexuels et la violence gratuite.",
          "Tout ce qui met en danger ou exploite des enfants.",
          "Les fausses promesses de guérison ou de richesse contre de l’argent, et toute autre tromperie.",
        ],
      },
      {
        h: "Contenus pour enfants",
        p: [
          "Un titre n’apparaît sur les profils enfants qu’après avoir été contrôlé par une personne de notre équipe.",
        ],
      },
      {
        h: "Classification par âge",
        p: [
          "Chaque titre porte une classification d’âge, et chaque profil n’affiche que ce qui correspond à son réglage.",
        ],
      },
      {
        h: "Prévenez-nous",
        p: [
          "Si un titre ne respecte pas cette politique, envoyez-nous une demande depuis Compte, puis Aide et assistance, avec le nom du titre et le moment concerné.",
        ],
      },
    ],
  },
  "community-guidelines": {
    title: "Règles de la communauté",
    intro:
      "Le mur, les commentaires et le chat en direct sont là pour s’encourager. Ces règles servent à les préserver.",
    sections: [
      {
        h: "À faire",
        li: [
          "Parlez avec respect, même en cas de désaccord.",
          "Partagez vos sujets de prière et témoignages avec vos propres mots.",
          "Protégez la vie privée : ne donnez pas le nom, l’adresse, le téléphone ou l’état de santé d’autres personnes sans leur accord.",
        ],
      },
      {
        h: "Interdit",
        li: [
          "Les insultes, menaces, harcèlement ou haine envers une personne, une église, un peuple ou une religion.",
          "Les contenus sexuels, ou tout ce qui met un enfant en danger.",
          "Les demandes d’argent, la vente, le spam ou les messages répétés.",
          "Les affirmations fausses présentées comme des faits et pouvant nuire, comme inciter à arrêter un traitement médical.",
          "Se faire passer pour quelqu’un d’autre.",
          "Les liens vers des contenus piratés.",
        ],
      },
      {
        h: "Signaler et bloquer",
        p: [
          "Le menu à côté d’une publication ou d’un commentaire permet de le signaler ou d’en bloquer l’auteur. Vous ne verrez plus les publications d’une personne bloquée, et elle n’en est pas informée.",
          "Un contenu signalé par plusieurs personnes peut être masqué automatiquement jusqu’à ce que notre équipe l’examine.",
        ],
      },
      {
        h: "Ce que nous faisons",
        p: [
          "Nous pouvons rétablir un contenu, le masquer, le supprimer, ou empêcher un compte de publier. Si vous pensez que nous avons fait une erreur, écrivez-nous depuis Compte, puis Aide et assistance.",
        ],
      },
      {
        h: "En danger ou en détresse ?",
        p: [
          "Shomerr n’est pas un service d’urgence. Si vous ou une autre personne êtes en danger, appelez le numéro d’urgence local ou rejoignez une personne de confiance près de vous.",
        ],
      },
    ],
  },
  takedown: {
    title: "Droits et retrait",
    intro:
      "Si vous pensez qu’un titre sur Shomerr utilise votre œuvre sans autorisation, dites-le-nous et nous l’examinerons.",
    sections: [
      {
        h: "Ce qu’il faut envoyer",
        li: [
          "Votre nom et, le cas échéant, l’organisation que vous représentez.",
          "L’œuvre concernée et la preuve que vous détenez les droits ou agissez pour leur titulaire.",
          "L’adresse de la page sur Shomerr.",
          "Comment vous joindre.",
          "Une déclaration attestant que les informations sont exactes.",
        ],
      },
      {
        h: "Où l’envoyer",
        p: [
          "À compléter : e-mail dédié aux droits et adresse postale. En attendant, utilisez Compte, puis Aide et assistance.",
        ],
      },
      {
        h: "La suite",
        li: [
          "Nous vérifions la demande et pouvons demander des précisions.",
          "Nous pouvons retirer le titre pendant la vérification.",
          "Nous informons la personne qui a fourni le titre, qui peut répondre.",
          "Nous retirons le titre ou le remettons en ligne, et vous informons du résultat.",
        ],
      },
      {
        h: "Fausses déclarations",
        p: [
          "Les déclarations sciemment fausses nuisent aux créateurs et peuvent avoir des conséquences juridiques.",
        ],
      },
    ],
  },
  refund: {
    title: "Politique de remboursement",
    intro:
      "Règles proposées pour les paiements. Elles doivent être relues par un juriste avant l’ouverture des paiements.",
    sections: [
      {
        h: "Quand nous remboursons",
        li: [
          "Vous avez été débité deux fois pour la même chose.",
          "Vous avez été débité sans recevoir l’accès, et nous ne pouvons pas y remédier.",
          "Un titre loué ou acheté ne fonctionne pas à cause d’un défaut de notre côté que nous ne pouvons pas corriger.",
        ],
      },
      {
        h: "Quand nous ne remboursons normalement pas",
        li: [
          "Une période de formule, une location ou un achat déjà utilisé.",
          "Les bons et cadeaux déjà utilisés.",
          "Les problèmes dus à votre connexion ou à un appareil non pris en charge.",
        ],
      },
      {
        h: "Comment demander",
        p: [
          "Ouvrez Compte, puis Aide et assistance, et indiquez la date, le montant et la référence du paiement figurant dans votre historique. Le remboursement passe par le moyen de paiement utilisé lorsque c’est possible.",
        ],
      },
      {
        h: "Vos droits légaux",
        p: [
          "Cette politique ne réduit aucun droit de rétractation ou de remboursement prévu par la loi de votre pays.",
          "À compléter après relecture juridique : les délais pour demander et pour répondre.",
        ],
      },
    ],
  },
};
