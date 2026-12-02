import type { Translation } from '../../types';
import type en from '../en/help';

const help: Translation<typeof en> = {
  ui: {
    searchPlaceholder: 'Pesquisar artigos de ajuda',
    searchLabel: 'Pesquisar ajuda',
    clearSearch: 'Limpar pesquisa',
    draftBanner: 'Rascunho para revisão por advogados antes do lançamento público. O texto pode mudar.',
    danger:
      'Se alguém estiver em perigo imediato, liga para o <strong>112</strong> ou fala logo com um adulto de confiança.',
    includeDevice: 'Incluir detalhes do dispositivo',
    eyebrow: 'CENTRO DE AJUDA',
    safetyEyebrow: 'SEGURANÇA',
    readGuidelines: 'Ler as Regras da Comunidade',
    contactSupport: 'Contactar o apoio',
    reportContent: 'Denunciar conteúdo',
  },
  tickets: {
    kind: {
      support: 'Apoio',
      bug: 'Relatório de erro',
      feedback: 'Opinião',
      report: 'Denúncia de segurança',
      copyright: 'Direitos de autor',
      appeal: 'Recurso',
    },
    status: {
      open: 'Aberto',
      waiting: 'À tua espera',
      resolved: 'Resolvido',
    },
    rowLabel: '{{subject}}, {{status}}',
    lastFromSupport: 'Knowzone: {{text}}',
    lastFromMe: 'Tu: {{text}}',
    loadError: 'Não foi possível carregar os teus pedidos',
    title: 'Os teus pedidos',
    filters: { all: 'Todos', open: 'Abertos', resolved: 'Resolvidos' },
    emptyTitle: 'Nada por aqui',
    emptyBody: 'As mensagens, relatórios de erros e denúncias que enviares aparecem aqui para os poderes acompanhar.',
  },
  centre: {
    eyebrow: 'APOIO',
    title: 'Centro de ajuda',
    greeting: 'Olá {{name}}, como podemos ajudar?',
    greetingAnonymous: 'Olá, como podemos ajudar?',
    openRequests: 'Os teus pedidos abertos',
    actions: {
      contact: { title: 'Contactar o apoio', body: 'Resposta em 1 dia útil' },
      bug: { title: 'Reportar um erro', body: 'Alguma coisa não funciona?' },
      feedback: { title: 'Enviar opinião', body: 'Ideias e sugestões' },
      report: { title: 'Denunciar conteúdo', body: 'Inseguro ou inadequado' },
    },
    browse: 'Ver por tema',
    popular: 'Perguntas populares',
    allFaqs: 'Todas as perguntas frequentes',
    safetyLegal: 'Segurança e questões legais',
    links: {
      guidelines: 'Regras da comunidade',
      blocked: 'Jogadores e conteúdos bloqueados',
      ai: 'Limitações e precisão da IA',
      terms: 'Termos de serviço',
      privacy: 'Política de privacidade',
      copyright: 'Direitos de autor e denúncia de conteúdos',
    },
    viewAll: 'Ver todos os teus pedidos ({{count}})',
  },
  faq: {
    title: 'Perguntas frequentes',
    all: 'Todas',
    results_one: '{{count}} resultado',
    results_other: '{{count}} resultados',
    results_many: '{{count}} resultados',
    helpfulQuestion: 'Isto respondeu à tua pergunta?',
    gladItHelped: 'Ainda bem que ajudou!',
    askTeam: 'Lamentamos. Pergunta à nossa equipa →',
    noResultsTitle: 'Sem respostas para “{{query}}”',
    noResultsBody: 'Experimenta outras palavras ou pergunta diretamente à nossa equipa.',
    stillNeedHelp: 'Ainda precisas de ajuda?',
    categories: {
      start: 'Primeiros passos',
      ai: 'Tutor de IA e ferramentas de estudo',
      videos: 'Vídeos',
      courses: 'Cursos',
      world: 'Knowzone World e recompensas',
      account: 'Conta e privacidade',
      payments: 'Planos e pagamentos',
      safety: 'Segurança e denúncias',
      teachers: 'Para professores',
    },
    items: {
      'what-is': {
        q: 'O que é o Knowzone AI?',
        a: 'O Knowzone transforma os teus apontamentos, PDFs e temas em resumos, flashcards, quizzes e vídeos explicativos curtos, com um tutor de IA para as tuas dúvidas e o Knowzone World para aprenderes a jogar.',
      },
      'first-pack': {
        q: 'Como crio o meu primeiro pacote de estudo?',
        a: 'Toca em Criar (o separador +) e depois cola apontamentos, carrega um ficheiro, escolhe um tema ou escolhe um vídeo. O Knowzone cria um resumo, flashcards e um quiz. Um pacote de estudo gasta 1 crédito de IA, e só se for criado com sucesso.',
      },
      streaks: {
        q: 'Como funcionam as sequências?',
        a: 'Aprende alguma coisa num dia (uma lição, quiz, nível ou sessão de estudo) e a tua sequência aumenta um dia. Se falhares um dia, recomeça, a não ser que tenhas um congelador de sequência.',
      },
      credits: {
        q: 'O que são créditos de IA?',
        a: 'Os créditos pagam as tarefas maiores de IA: um pacote de estudo custa 1 e um vídeo explicativo 1–5, conforme a duração. As contas novas recebem {{welcome}}. Cada convite dá {{referral}} e o Plus junta {{plusMonthly}} por mês. Os créditos só são usados quando a geração é bem-sucedida.',
      },
      'tutor-limit': {
        q: 'Quantas perguntas posso fazer ao tutor?',
        a: 'As contas Grátis têm {{tutorFree}} perguntas ao tutor por dia, o Plus {{tutorPlus}} e o Pro {{tutorPro}}. A contagem recomeça à meia-noite. As perguntas ao tutor não gastam créditos de IA.',
      },
      'ai-wrong': {
        q: 'A IA errou numa coisa. O que devo fazer?',
        a: 'A IA pode cometer erros, sobretudo em cálculos, acontecimentos recentes e detalhes muito específicos do programa. Confirma os factos importantes no teu manual ou com o teu professor, e usa “Reportar um problema” na resposta ou no vídeo para o podermos corrigir.',
      },
      'ai-data': {
        q: 'O material que carrego é usado para treinar a IA?',
        a: 'Não, a não ser que ligues “Ajudar a melhorar o Knowzone AI” em Definições → Privacidade. Está desligado por defeito. Os teus ficheiros são usados para criar o teu material de estudo.',
      },
      'video-length': {
        q: 'Porque não posso escolher um vídeo de 3 ou 5 minutos?',
        a: 'As explicações mais longas fazem parte do Knowzone Plus e do Pro. As contas Grátis podem criar vídeos de 30 segundos e de 1 minuto.',
      },
      'video-failed': {
        q: 'O meu vídeo não terminou de ser gerado',
        a: 'Abre-o em Os meus vídeos e toca em Tentar novamente. Não te são cobrados créditos por um vídeo que falha.',
      },
      certificate: {
        q: 'Os cursos dão certificado?',
        a: 'Não. Os cursos servem para aprender, com aulas em vídeo, leituras e quizzes, e terminar um dá-te XP e moedas. Os certificados virão com os livros da própria Knowzone.',
      },
      'course-progress': {
        q: 'O meu progresso nos cursos fica guardado?',
        a: 'Sim. Continua onde paraste a partir do Início ou de Perfil → Os meus cursos.',
      },
      coins: {
        q: 'O que posso fazer com as moedas?',
        a: 'Gasta as moedas na loja de Recompensas em itens de avatar, molduras de perfil, títulos e congeladores de sequência. As moedas não podem ser trocadas por dinheiro nem por créditos de IA.',
      },
      'leaderboard-privacy': {
        q: 'Posso esconder-me das classificações?',
        a: 'Sim. Em Knowzone World → Definições, desliga as classificações ou aparece como explorador anónimo.',
      },
      password: {
        q: 'Esqueci-me da palavra-passe',
        a: 'No ecrã de entrada, toca em “Esqueceste a palavra-passe?” e enviamos-te por email um código de 6 dígitos para definires uma nova.',
      },
      export: {
        q: 'Como descarrego os meus dados?',
        a: 'Definições → Descarregar os meus dados dá-te tudo o que guardamos sobre ti num ficheiro, ou num link por email.',
      },
      delete: {
        q: 'Como elimino a minha conta?',
        a: 'Definições → Eliminar conta. Tens 14 dias para mudar de ideias: se voltares a entrar, a eliminação é cancelada. Depois disso, a tua conta e os teus dados são removidos para sempre.',
      },
      refund: {
        q: 'Posso pedir um reembolso?',
        a: 'O teu primeiro pagamento de um plano é reembolsado na totalidade se pedires durante 7 dias. Vai a Definições → Reembolsos e ajuda com pagamentos. As renovações são analisadas caso a caso.',
      },
      cancel: {
        q: 'Como cancelo a minha subscrição?',
        a: 'Definições → Subscrição → Cancelar subscrição. Manténs o teu plano até ao fim do período que pagaste. Os planos da App Store e do Google Play são cancelados na loja.',
      },
      transfer: {
        q: 'Paguei por transferência bancária mas o meu plano não está ativo',
        a: 'As transferências podem demorar alguns minutos. Abre a Subscrição, toca no pagamento pendente e escolhe “Já enviei o dinheiro”. Se mesmo assim não aparecer, contacta a ajuda com pagamentos indicando a tua referência.',
      },
      report: {
        q: 'Como denuncio alguma coisa?',
        a: 'Usa “Denunciar” num vídeo, resposta do tutor ou jogador, ou vai a Ajuda → Denunciar conteúdo inadequado. Um moderador analisa as denúncias em 24 horas, e a pessoa não fica a saber quem a denunciou.',
      },
      block: {
        q: 'Como bloqueio alguém?',
        a: 'Numa classificação ou lista de amigos, toca em ⋯ ao lado do jogador e escolhe Bloquear. Deixam de se ver nas classificações e nas batalhas. Gere os jogadores bloqueados em Definições → Jogadores e conteúdos bloqueados.',
      },
      danger: {
        q: 'Alguém está em perigo',
        a: 'Se alguém estiver em perigo imediato, liga para o 112 (o número de emergência da Nigéria) ou fala logo com um adulto de confiança. Depois denuncia-nos a situação para podermos agir sobre a conta.',
      },
      'class-code': {
        q: 'Como entram os alunos na minha turma?',
        a: 'Partilha o código de entrada da tua turma, com 6 caracteres. Os alunos introduzem-no no Knowzone e aparecem logo na tua turma.',
      },
      'class-reports': {
        q: 'Quando aparecem os relatórios da turma?',
        a: 'Assim que os alunos começam os exercícios que atribuíste. Cada tarefa mostra as notas e os temas em que os alunos têm mais dificuldade.',
      },
    },
  },
  contact: {
    title: 'Contactar o apoio',
    intro: 'A nossa equipa lê todas as mensagens e normalmente responde em 1 dia útil, aqui na app.',
    topicQuestion: 'Sobre o que é?',
    topics: {
      account: 'Conta e entrada',
      learning: 'Lições e cursos',
      ai: 'Tutor de IA e ferramentas de estudo',
      payments: 'Planos e pagamentos',
      technical: 'A app não funciona',
      safety: 'Preocupação de segurança',
      other: 'Outra coisa',
    },
    paymentsTip:
      'Reembolsos, cobranças duplicadas e planos em falta resolvem-se mais depressa através da Ajuda com pagamentos.',
    safetyTip:
      'Queres denunciar uma pessoa ou um conteúdo? Usa Denunciar conteúdo para que um moderador o veja primeiro.',
    subject: 'Assunto',
    subjectPlaceholder: 'Algumas palavras sobre o problema',
    suggestions: 'ISTO PODE AJUDAR',
    suggestion: '{{question}} →',
    message: 'Mensagem',
    messagePlaceholder: 'O que aconteceu, o que esperavas e o que já tentaste',
    sendError: 'Não foi possível enviar a tua mensagem. Tenta novamente.',
    send: 'Enviar mensagem',
    footer:
      'As respostas aparecem em Ajuda → Os teus pedidos. Nunca partilhes a tua palavra-passe: a equipa do Knowzone nunca ta vai pedir.',
  },
  feedback: {
    title: 'Enviar opinião',
    moods: {
      '1': 'Muito insatisfeito',
      '2': 'Insatisfeito',
      '3': 'Razoável',
      '4': 'Satisfeito',
      '5': 'Adoro',
    },
    areas: {
      tutor: 'Tutor de IA',
      packs: 'Pacotes de estudo',
      videos: 'Vídeos',
      courses: 'Cursos',
      world: 'Knowzone World',
      rewards: 'Recompensas',
      design: 'Design',
      new: 'Algo novo',
    },
    sendError: 'Não foi possível enviar a tua opinião',
    thanksTitle: 'Obrigado!',
    thanksBody:
      'Todas as sugestões são lidas pelas pessoas que constroem o Knowzone. As tuas ideias definem aquilo em que trabalhamos a seguir.',
    seeRequests: 'Ver os teus pedidos',
    feelQuestion: 'O que achas do Knowzone?',
    aboutQuestion: 'Sobre o que é? (opcional)',
    label: 'A tua opinião',
    placeholderUnhappy: 'O que te tem frustrado? Gostávamos muito de o resolver.',
    placeholderHappy: 'O que adoras, e o que tornaria o Knowzone ainda melhor?',
    send: 'Enviar opinião',
    bugFooter: 'Alguma coisa está avariada? <link>Reporta antes um erro</link> para os nossos engenheiros o verem.',
  },
  bug: {
    title: 'Reportar um erro',
    intro: 'Conta-nos o que correu mal. Quanto mais detalhes, mais depressa o conseguimos corrigir.',
    whatLabel: 'O que correu mal?',
    whatPlaceholder: 'ex.: O quiz bloqueia na pergunta 3',
    whereQuestion: 'Em que parte da app?',
    areas: {
      signIn: 'Entrada',
      home: 'Início',
      tutor: 'Tutor de IA',
      packs: 'Pacotes de estudo',
      videos: 'Vídeos',
      courses: 'Cursos',
      world: 'Knowzone World',
      payments: 'Pagamentos',
      other: 'Outra',
    },
    stepsLabel: 'Passos para o erro acontecer',
    stepsPlaceholder: '1. Abre um pacote de estudo\n2. Começa o quiz\n3. Responde à pergunta 2…',
    expectedLabel: 'O que esperavas? (opcional)',
    expectedPlaceholder: 'ex.: Devia aparecer a pergunta seguinte',
    frequencyQuestion: 'Com que frequência?',
    frequency: {
      always: 'Sempre',
      sometimes: 'Às vezes',
      once: 'Só uma vez',
    },
    screenshotAdded: 'Captura de ecrã adicionada',
    addScreenshot: 'Adicionar uma captura de ecrã',
    addScreenshotOptional: 'Adicionar uma captura de ecrã (opcional)',
    photosError: 'Não foi possível abrir as tuas fotos. Podes enviar o relatório na mesma, sem captura de ecrã.',
    sendError: 'Não foi possível enviar o relatório',
    send: 'Enviar relatório de erro',
  },
  report: {
    reasons: {
      bullying: 'Bullying ou assédio',
      name: 'Nome ou avatar inadequado',
      cheating: 'Batota em batalhas ou classificações',
      impersonation: 'Fazer-se passar por outra pessoa',
      'underage-risk': 'Pedir dados pessoais ou um encontro',
      inappropriate: 'Sexual, violento ou inadequado para estudantes',
      harmful: 'Nocivo ou perigoso',
      hate: 'Ódio ou discriminação',
      incorrect: 'Informação errada ou enganadora',
      spam: 'Spam ou burla',
      copyright: 'Copia o trabalho de outra pessoa',
      other: 'Outra coisa',
    },
    types: {
      player: 'Um jogador',
      video: 'Um vídeo',
      'tutor-answer': 'Uma resposta do tutor',
      course: 'Um curso ou lição',
      other: 'Outra coisa',
    },
    titleFor: {
      player: 'Denunciar jogador',
      video: 'Denunciar vídeo',
      'tutor-answer': 'Denunciar resposta',
      course: 'Denunciar curso',
      lesson: 'Denunciar lição',
      'study-pack': 'Denunciar pacote de estudo',
      other: 'Denunciar conteúdo',
    },
    hideToggle: {
      video: 'Esconder este vídeo de mim',
      'tutor-answer': 'Esconder esta resposta de mim',
      course: 'Esconder este curso de mim',
      lesson: 'Esconder esta lição de mim',
      'study-pack': 'Esconder este pacote de estudo de mim',
      other: 'Esconder este conteúdo de mim',
    },
    hiddenNow: {
      video: 'Este vídeo está agora escondido para ti',
      'tutor-answer': 'Esta resposta está agora escondida para ti',
      course: 'Este curso está agora escondido para ti',
      lesson: 'Esta lição está agora escondida para ti',
      'study-pack': 'Este pacote de estudo está agora escondido para ti',
      other: 'Este conteúdo está agora escondido para ti',
    },
    sendError: 'Não foi possível enviar a tua denúncia. Tenta novamente.',
    thanksTitle: 'Obrigado pela denúncia',
    thanksBodyPlayer: 'Um moderador vai analisá-la em 24 horas. O jogador não vai saber quem o denunciou.',
    thanksBodyContent: 'Um moderador vai analisá-la em 24 horas. O criador não vai saber quem o denunciou.',
    reference: 'REFERÊNCIA {{id}}',
    nextTitle: 'O que acontece a seguir',
    next: {
      review: 'Um moderador com formação verifica-a à luz das nossas Regras da Comunidade',
      action: 'Se violar as regras, removemos o conteúdo ou restringimos a conta',
      follow: 'Podes acompanhar a denúncia em Ajuda → Os teus pedidos',
      blocked: '{{name}} está bloqueado. Podes desbloquear quando quiseres nas Definições',
    },
    viewReport: 'Ver denúncia',
    whatQuestion: 'O que estás a denunciar?',
    playerName: 'Nome do jogador',
    whichOne: 'Qual?',
    playerPlaceholder: 'Nome tal como aparece na classificação',
    itemPlaceholder: 'Título, ou onde o viste',
    wrongQuestion: 'Qual é o problema?',
    copyrightLink: 'O trabalho é teu? Envia antes uma notificação de direitos de autor →',
    detailsLabel: 'Conta-nos mais (opcional)',
    detailsPlaceholder: 'O que aconteceu? Quando? Tudo o que ajude um moderador a perceber.',
    alsoBlock: 'Bloquear também {{name}}',
    alsoBlockHint: 'Deixam de se ver nas classificações e nas batalhas',
    hideHint: 'Não vai aparecer nos teus feeds enquanto o analisamos',
    alsoBlockLabel: 'Bloquear também',
    hideLabel: 'Esconder de mim',
    send: 'Enviar denúncia',
  },
  blocked: {
    title: 'Bloqueados e escondidos',
    types: {
      video: 'Vídeo',
      course: 'Curso',
      lesson: 'Lição',
      'study-pack': 'Pacote de estudo',
      'tutor-answer': 'Resposta do tutor',
      player: 'Jogador',
      other: 'Conteúdo',
    },
    blockedOn: 'Bloqueado a {{date}}',
    hiddenOn: '{{type}} · escondido a {{date}}',
    playersTab: 'Jogadores ({{count}})',
    contentTab: 'Conteúdos ({{count}})',
    playersIntro:
      'Os jogadores bloqueados não te veem, e tu não os vês, nas classificações, listas de amigos ou batalhas de quiz. Eles não são avisados.',
    contentIntro: 'Os vídeos e outros conteúdos que escondeste ou denunciaste ficam fora dos teus feeds.',
    noPlayers: 'Nenhum jogador bloqueado',
    noContent: 'Nada escondido',
    noPlayersHint: 'Toca em ⋯ ao lado de um jogador numa classificação para o bloquear ou denunciar.',
    noContentHint: 'Usa Denunciar num vídeo ou resposta para o esconderes.',
    unblock: 'Desbloquear',
    show: 'Mostrar',
    unblockTitle: 'Desbloquear {{name}}?',
    showTitle: 'Mostrar isto outra vez?',
    unblockBody: 'Vão voltar a ver-se nas classificações e nas batalhas. A pessoa não vai ser avisada.',
    showBody: 'Pode voltar a aparecer nos teus feeds. A tua denúncia continua com os nossos moderadores.',
    showAgain: 'Mostrar outra vez',
  },
  ticket: {
    acks: {
      support: 'Obrigado pelo contacto. Um membro da equipa Knowzone vai responder aqui, normalmente em 1 dia útil.',
      bug: 'Obrigado pelo relatório. Os nossos engenheiros analisam cada erro. Atualizamos este pedido se precisarmos de mais detalhes ou quando estiver resolvido.',
      feedback:
        'Obrigado! A equipa de produto lê todas as sugestões. Não respondemos a cada uma, mas elas orientam o que construímos.',
      report:
        'Obrigado por ajudares a manter o Knowzone seguro. Um moderador analisa as denúncias em 24 horas. A pessoa denunciada não sabe quem a denunciou.',
      copyright: 'Recebemos a tua notificação e vamos analisá-la em 3 dias úteis.',
      appeal: 'Recebemos o teu recurso. Um moderador diferente de quem tomou a decisão vai analisá-lo em 3 dias úteis.',
    },
    eyebrow: 'PEDIDO',
    notFound: 'Não encontrámos este pedido.',
    eyebrowWithId: '{{kind}} · {{id}}',
    sendError: 'Não foi possível enviar. Tenta novamente.',
    updateError: 'Não foi possível atualizar este pedido',
    created: 'Enviado! Guarda a tua referência <strong>{{id}}</strong>. As respostas aparecem aqui.',
    opened: 'Aberto a {{date}}',
    support: 'APOIO KNOWZONE',
    detailsSent: 'DETALHES QUE ENVIASTE',
    meta: {
      app: 'App',
      platform: 'Dispositivo',
      screen: 'Ecrã',
      area: 'Onde',
      frequency: 'Frequência',
      type: 'Tipo de item',
      title: 'Item',
      reason: 'Motivo',
      rating: 'Avaliação',
      reference: 'Referência',
      screenshot: 'Captura de ecrã',
    },
    screenshotAttached: 'Captura de ecrã anexada',
    replyToReopen: 'Responde para reabrir este pedido',
    addDetails: 'Adicionar mais detalhes',
    reply: 'Responder',
    sendReply: 'Enviar resposta',
    solved: 'O meu problema está resolvido',
  },
  legal: {
    lastUpdated: 'Última atualização: {{date}}',
    shortVersion: 'A VERSÃO CURTA',
    plainWords: 'EM PALAVRAS SIMPLES',
    contents: 'Índice',
    reportSomething: 'Denunciar alguma coisa',
    reportWrongAnswer: 'Reportar uma resposta errada',
    related: 'RELACIONADO',
    copyrightLink: 'Direitos de autor e denúncia de conteúdos',
    docs: {
      terms: {
        title: 'Termos de Serviço',
        eyebrow: 'LEGAL',
        summary: [
          'Tens de ter 13 anos ou mais, ou a autorização de um pai, mãe ou encarregado de educação.',
          'Os teus apontamentos e ficheiros continuam teus. Autorizas-nos a processá-los para criar o teu material de estudo.',
          'A IA pode cometer erros. Confirma os factos importantes antes de confiares neles.',
          'Os planos pagos renovam até serem cancelados; os primeiros pagamentos são reembolsáveis durante 7 dias.',
          'Sê simpático e honesto. Podemos limitar ou suspender contas que violem as regras.',
        ],
        sections: {
          who: {
            title: '1. Quem somos e estes termos',
            body: [
              'O Knowzone AI (“Knowzone”, “nós”) oferece uma app de aprendizagem com IA para estudantes e professores. Estes termos são um acordo entre ti e o Knowzone. Ao criares uma conta ou usares a app, aceitas estes termos.',
              'Se tens menos de 18 anos, lê estes termos com um pai, mãe ou encarregado de educação.',
            ],
          },
          account: {
            title: '2. A tua conta',
            body: ['Para usares o Knowzone tens de:'],
            bullets: [
              'Ter pelo menos 13 anos, ou autorização de um pai, mãe ou encarregado de educação',
              'Dar dados corretos e manter a tua palavra-passe privada',
              'Usar uma única conta pessoal. As contas não podem ser partilhadas, vendidas nem transferidas',
              'Avisar-nos de imediato se achares que outra pessoa está a usar a tua conta',
            ],
          },
          content: {
            title: '3. O teu conteúdo',
            body: [
              'És dono dos apontamentos, ficheiros, perguntas e outros materiais que adicionas (“o teu conteúdo”). Autorizas-nos a guardar e processar o teu conteúdo apenas para pôr o Knowzone a funcionar para ti: por exemplo, para criar resumos, flashcards, quizzes e vídeos.',
              'Carrega apenas material que tenhas o direito de usar. Não carregues informação pessoal de outras pessoas sem autorização.',
            ],
          },
          ai: {
            title: '4. Funcionalidades de IA',
            body: [
              'O Knowzone usa inteligência artificial para gerar explicações, resumos, quizzes e vídeos. O resultado da IA pode estar incompleto ou errado. É uma ajuda ao estudo, não um substituto dos teus professores, manuais ou orientações oficiais dos exames. Vê “Limitações e precisão da IA” para saberes mais.',
              'As contas Grátis têm limites diários (por exemplo, {{tutorFree}} perguntas ao tutor por dia). As tarefas maiores de IA gastam créditos de IA, que não têm valor em dinheiro.',
            ],
          },
          rules: {
            title: '5. Usar o Knowzone de forma responsável',
            body: ['Comprometes-te a não:'],
            bullets: [
              'Violar as Regras da Comunidade ou qualquer lei',
              'Usar o Knowzone para fazer batota em exames ou avaliações onde isso não é permitido',
              'Fazer bullying, ameaçar ou partilhar conteúdo nocivo com outros utilizadores',
              'Tentar contornar limites, extrair dados do serviço ou interferir no seu funcionamento',
              'Carregar material que viole os direitos de autor de outra pessoa',
            ],
          },
          paid: {
            title: '6. Planos, pagamentos e reembolsos',
            body: [
              'Os planos pagos são cobrados antecipadamente. Os planos pagos com cartão ou pela loja de apps renovam automaticamente até cancelares; os pagamentos por transferência bancária e USSD cobrem um período e não renovam. Podes cancelar a qualquer momento e manter o acesso até ao fim do período que pagaste.',
              'O teu primeiro pagamento de um plano é reembolsado na totalidade se pedires durante 7 dias. Outros pedidos de reembolso são analisados caso a caso e conforme exigido por lei. As compras na App Store e no Google Play seguem também as regras de reembolso da respetiva loja.',
              'Avisamos-te com antecedência antes de mudarmos o preço de um plano que tenhas subscrito.',
            ],
          },
          rewards: {
            title: '7. XP, moedas e recompensas',
            body: [
              'O XP, as moedas, as sequências, as medalhas e outras recompensas fazem parte da experiência de aprendizagem. Não têm valor em dinheiro e não podem ser vendidos, transferidos nem trocados por dinheiro.',
            ],
          },
          moderation: {
            title: '8. Moderação, restrição e suspensão',
            body: [
              'Podemos remover conteúdos, restringir funcionalidades ou suspender uma conta que viole estes termos ou as Regras da Comunidade, ou para proteger os utilizadores. Vamos dizer-te porquê e como recorrer. Violações graves ou repetidas podem levar ao encerramento da conta.',
            ],
          },
          ending: {
            title: '9. Encerrar a tua conta',
            body: [
              'Podes eliminar a tua conta a qualquer momento nas Definições. A eliminação produz efeito após um período de 14 dias, durante o qual voltar a entrar a cancela.',
            ],
          },
          liability: {
            title: '10. A nossa responsabilidade perante ti',
            body: [
              'Esforçamo-nos por manter o Knowzone disponível, correto e seguro, mas não podemos garantir que esteja sempre livre de erros ou interrupções. Nada nestes termos limita os direitos que tens ao abrigo da lei nigeriana de proteção do consumidor.',
            ],
          },
          changes: {
            title: '11. Alterações e contacto',
            body: [
              'Podemos atualizar estes termos. Se as alterações forem significativas, avisamos-te na app antes de entrarem em vigor. Tens dúvidas? Contacta-nos através de Ajuda → Contactar o apoio na app.',
              'Estes termos regem-se pelas leis da República Federal da Nigéria.',
            ],
          },
          shops: {
            title: '12. Comprar livros noutras lojas',
            body: [
              'Alguns manuais na Knowzone têm ligações «Onde comprar» para lojas online como a Amazon e a Jumia. A Knowzone pode ganhar uma pequena comissão com as compras feitas através dessas ligações. Não altera o preço que pagas.',
              'Como Associado da Amazon, a Knowzone ganha com compras qualificadas.',
              'Compras à loja, não à Knowzone: aplicam-se os termos, os preços, a entrega e as devoluções da loja.',
            ],
          },
        },
      },
      privacy: {
        title: 'Política de Privacidade',
        eyebrow: 'LEGAL',
        summary: [
          'Nunca vendemos os teus dados e não há anúncios nas lições.',
          'Usamos os teus dados para pôr o Knowzone a funcionar e personalizar a tua aprendizagem.',
          'O teu material não é usado para treinar IA, a não ser que ligues essa opção.',
          'Podes descarregar ou eliminar os teus dados a qualquer momento nas Definições.',
        ],
        sections: {
          scope: {
            title: '1. Sobre esta política',
            body: [
              'Esta política explica que dados pessoais o Knowzone recolhe, porquê, e os teus direitos ao abrigo da Nigeria Data Protection Act 2023 (NDPA) e de outras leis que se apliquem a ti.',
              'Em app.knowzoneai.com, o Knowzone guarda algumas coisas no teu navegador e só conta as visitas se concordares. A nossa Política de Cookies (app.knowzoneai.com/legal/cookies) explica o que são e como mudar a tua escolha.',
            ],
          },
          collect: {
            title: '2. O que recolhemos',
            body: ['Recolhemos:'],
            bullets: [
              'Dados da conta: nome, email, palavra-passe (guardada de forma segura, nunca em texto simples), método de entrada',
              'Perfil e preferências de aprendizagem: turma, disciplinas, objetivos, datas de exames, idioma',
              'O teu conteúdo: apontamentos, ficheiros, perguntas e o material de estudo criado a partir deles',
              'Atividade de aprendizagem: lições, quizzes, notas, XP, sequências e tempo gasto',
              'Pagamentos: plano, valor e estado. Os dados do cartão são tratados pelo Flutterwave ou pela loja de apps; nunca vemos números de cartão completos',
              'Informação do dispositivo e da sessão: tipo de dispositivo, versão da app e localização aproximada da entrada, para manter a tua conta segura',
              'Mensagens que nos envias: pedidos de apoio, relatórios de erros, opiniões e denúncias',
            ],
          },
          use: {
            title: '3. Como os usamos',
            body: ['Usamos os teus dados para:'],
            bullets: [
              'Disponibilizar o Knowzone e gerar o teu material de estudo',
              'Personalizar recomendações, revisões e lembretes',
              'Manter as contas e a comunidade seguras, incluindo a moderação',
              'Processar pagamentos e emitir recibos',
              'Responder a pedidos de apoio e resolver problemas',
              'Melhorar o produto com estatísticas que não te identificam',
            ],
          },
          ai: {
            title: '4. Processamento por IA',
            body: [
              'Para gerar material de estudo e respostas do tutor, o texto relevante é enviado ao nosso fornecedor de IA (OpenAI) para ser processado. Não é usado para treinar os modelos deles.',
              'Quando falas com a Kora, o teu telemóvel ou navegador transforma a tua voz em texto com o seu próprio serviço de reconhecimento de voz (da Google ou da Apple). O Knowzone recebe apenas o texto, nunca a gravação. A Kora só ouve quando tens Ouvir “Hey Kora” ligado ou estás a usar o microfone do quadro, e a escuta volta a estar desligada sempre que abres o Knowzone.',
              'O teu conteúdo só é usado para melhorar as funcionalidades de IA do próprio Knowzone se ligares “Ajudar a melhorar o Knowzone AI” em Definições → Privacidade. Está desligado por defeito e podes desligá-lo a qualquer momento.',
            ],
          },
          share: {
            title: '5. Com quem os partilhamos',
            body: [
              'Partilhamos dados apenas com prestadores de serviços que nos ajudam a pôr o Knowzone a funcionar (alojamento, processamento por IA, pagamentos, email), ao abrigo de contratos que os protegem; com o teu professor, se entrares na turma dele (o teu progresso nas tarefas dele); e quando a lei o exige. Nunca vendemos dados pessoais.',
              'Algumas lições dos cursos incluem vídeos do YouTube, reproduzidos no leitor do YouTube. O Knowzone usa os Serviços de API do YouTube para encontrar esses vídeos. Ao vê-los, aceitas os Termos de Serviço do YouTube (youtube.com/t/terms), e a Política de Privacidade da Google (policies.google.com/privacy) aplica-se aos dados que o YouTube recolhe.',
            ],
          },
          children: {
            title: '6. Crianças e jovens',
            body: [
              'Muitos dos nossos utilizadores são estudantes. Os utilizadores com menos de 13 anos precisam da autorização de um pai, mãe ou encarregado de educação. As classificações mostram apenas o nome próprio e a inicial, e podes esconder-te delas. Os pais podem contactar-nos para rever ou eliminar os dados do seu filho.',
            ],
          },
          keep: {
            title: '7. Durante quanto tempo os guardamos',
            body: [
              'Guardamos os teus dados enquanto a tua conta estiver aberta. Quando eliminas a tua conta, removemos os teus dados pessoais após o período de 14 dias, exceto os registos que a lei nos obriga a guardar (como os registos de pagamentos).',
            ],
          },
          rights: {
            title: '8. Os teus direitos',
            body: ['Podes:'],
            bullets: [
              'Aceder aos teus dados e descarregá-los (Definições → Descarregar os meus dados)',
              'Corrigir os teus dados (Definições → Editar perfil)',
              'Eliminar a tua conta (Definições → Eliminar conta)',
              'Opor-te a processamentos opcionais ou retirar o consentimento para eles, como a melhoria da IA ou o marketing',
              'Apresentar queixa à Nigeria Data Protection Commission (NDPC)',
            ],
          },
          security: {
            title: '9. Segurança',
            body: [
              'Protegemos os teus dados com encriptação em trânsito, armazenamento seguro de palavras-passe e controlos de acesso. Podes ver os dispositivos e terminar a sessão neles em Definições → Dispositivos.',
            ],
          },
          contact: {
            title: '10. Contacto',
            body: [
              'Para dúvidas ou pedidos sobre privacidade, usa Ajuda → Contactar o apoio na app e escolhe “Conta e privacidade”.',
            ],
          },
        },
      },
      cookies: {
        title: 'Política de Cookies',
        eyebrow: 'LEGAL',
        summary: [
          'O Knowzone guarda no teu navegador o que precisa para continuares com sessão iniciada, no teu idioma.',
          'Só contamos as visitas se concordares, sem cookies e sem te identificar.',
          'Os vídeos do YouTube são reproduzidos no leitor do próprio YouTube, segundo as regras da Google.',
          'Podes mudar a tua escolha a qualquer momento nas Definições de cookies.',
        ],
        sections: {
          about: {
            title: '1. Sobre esta política',
            body: [
              'Esta política é sobre o Knowzone num navegador web (app.knowzoneai.com). Explica o que o Knowzone guarda no teu navegador, porquê, e as escolhas que tens. A nossa Política de Privacidade explica como usamos os dados pessoais em geral.',
              'Um cookie é um pequeno ficheiro que um site guarda no teu navegador. Os navegadores também têm “armazenamento local”, que funciona de forma parecida. O Knowzone coloca apenas um cookie seu e guarda tudo o resto no armazenamento local.',
            ],
          },
          essential: {
            title: '2. O que o Knowzone precisa para funcionar',
            body: [
              'Estes estão sempre ativos, porque o Knowzone não funciona sem eles. Não usamos nenhum deles para publicidade nem para te seguir noutros sites:',
            ],
            bullets: [
              'O teu início de sessão: uma sessão guardada no armazenamento local (o nome começa por “sb-”), para continuares com sessão iniciada até saíres',
              'O teu idioma, o tamanho do texto e outras escolhas de apresentação (nomes que começam por “knowzone.”, como knowzone.language)',
              'O teu trabalho neste dispositivo: exames em curso, e cópias dos teus pacotes de estudo, conversas com o tutor, progresso nos cursos e nos jogos, para que as páginas abram depressa',
              'A página que estavas a abrir antes de iniciares sessão, para te levarmos de volta a ela. É esquecida quando fechas o separador',
              'A tua escolha de cookies: um cookie chamado kz_consent (vê a secção 3)',
            ],
          },
          choice: {
            title: '3. A tua escolha de cookies',
            body: [
              'Na tua primeira visita, perguntamos o que aceitas. A tua resposta fica guardada num único cookie, chamado kz_consent, durante 12 meses, para não voltarmos a perguntar em cada página. Contém apenas a tua resposta, nada sobre ti.',
              'Seja qual for a tua escolha, os itens da secção 2 mantêm-se, porque o Knowzone precisa deles para funcionar.',
            ],
          },
          analytics: {
            title: '4. Contagem de visitas',
            body: [
              'Se escolheres “Aceitar tudo”, ou ligares “Contagem de visitas”, usamos o Vercel Web Analytics para contar quantas pessoas visitam cada página, a página que as trouxe até nós, e o país, o navegador e o tipo de dispositivo que usam. Não usa cookies, não te identifica nem te segue noutros sites. Só vemos totais, que nos mostram que páginas são úteis.',
              'Enquanto não concordares, não é carregado de todo. Se escolheres “Só os essenciais”, fica desligado.',
            ],
          },
          others: {
            title: '5. YouTube e outros serviços',
            body: ['Algumas partes do Knowzone vêm de outras empresas, que seguem as suas próprias regras:'],
            bullets: [
              'YouTube: as aulas em vídeo são reproduzidas no leitor do próprio YouTube, no modo de privacidade melhorada (youtube-nocookie.com). O YouTube pode guardar dados no teu navegador quando reproduzes um vídeo. Aplica-se a Política de Privacidade da Google (policies.google.com/privacy)',
              'Iniciar sessão com a Google ou a Apple: fazes isso na página delas, que usa os seus próprios cookies',
              'Pagar na web: pagas na página segura da Flutterwave, que usa os seus próprios cookies',
              'Livros gratuitos: alguns abrem a partir do site da própria editora dentro do Knowzone, e esse site pode colocar os seus próprios cookies',
            ],
          },
          change: {
            title: '6. Mudar a tua escolha',
            body: ['Tu é que decides:'],
            bullets: [
              'Muda a tua escolha a qualquer momento: “Cookie settings” no fundo das páginas do nosso site, ou Definições → Privacidade → Definições de cookies no Knowzone na web',
              'Terminar sessão: isto remove o teu início de sessão deste navegador',
              'Apagar tudo: nas definições do teu navegador, apaga os cookies e os dados do site knowzoneai.com. Isto termina a tua sessão neste dispositivo e remove o trabalho que só estava guardado aqui. Voltaremos a pedir a tua escolha de cookies',
            ],
          },
          contact: {
            title: '7. Contacto',
            body: ['Tens dúvidas? Usa Ajuda → Contactar o apoio na app, ou envia um email para info@knowzoneai.com.'],
          },
        },
      },
      guidelines: {
        title: 'Regras da Comunidade',
        eyebrow: 'SEGURANÇA',
        summary: [
          'Sê simpático. Toda a gente aqui está a aprender.',
          'Sê honesto. Ganha o teu XP, não faças batota.',
          'Mantém os dados pessoais privados.',
          'Viste algo errado? Denuncia.',
        ],
        sections: {
          kind: {
            title: 'Sê simpático e respeitador',
            body: [
              'Nada de bullying, assédio, ameaças, ódio ou gozar com alguém pela forma como aprende, pelo aspeto ou pelo sítio de onde vem.',
            ],
          },
          safe: {
            title: 'Mantém tudo seguro e adequado à idade',
            body: ['Não partilhes nem cries:'],
            bullets: [
              'Conteúdo sexual, violento ou chocante',
              'Conteúdo que incentive a automutilação, as drogas ou desafios perigosos',
              'Burlas, spam ou links para sites inseguros',
            ],
          },
          private: {
            title: 'Protege a tua privacidade',
            body: [
              'Não partilhes o teu número de telefone, morada, horário escolar ou palavras-passe, nem os de outras pessoas. A equipa do Knowzone nunca te vai pedir a palavra-passe.',
            ],
          },
          honest: {
            title: 'Joga limpo',
            body: [
              'Não faças batota nas batalhas ou classificações, não uses mais de uma conta e não uses o Knowzone para fazer batota em exames. Usa a IA para perceber, não para copiar.',
            ],
          },
          names: {
            title: 'Nomes e avatares',
            body: ['Escolhe nomes e avatares simpáticos e que não finjam ser outra pessoa.'],
          },
          enforce: {
            title: 'O que acontece se as regras forem violadas',
            body: [
              'Dependendo da gravidade, podemos remover conteúdos, dar um aviso, restringir funcionalidades como as classificações e as batalhas, ou suspender a conta. Podes recorrer de qualquer decisão no ecrã de estado da conta.',
            ],
          },
          report: {
            title: 'Denúncias',
            body: [
              'Denuncia jogadores e conteúdos com “Denunciar” ou a partir da Ajuda. As denúncias são confidenciais. Se alguém estiver em perigo imediato, liga primeiro para o 112 ou fala com um adulto de confiança.',
            ],
          },
        },
      },
      ai: {
        title: 'Limitações e precisão da IA',
        eyebrow: 'COMO A IA FUNCIONA AQUI',
        summary: [
          'A IA pode estar errada com toda a confiança. Confirma os factos importantes.',
          'Usa-a em conjunto com os teus professores, manuais e o programa oficial.',
          'Encontraste um erro? Reporta-o para o podermos corrigir.',
        ],
        sections: {
          what: {
            title: 'O que a nossa IA faz',
            body: [
              'O Knowzone usa grandes modelos de linguagem (atualmente da OpenAI) para explicar temas, responder a perguntas e transformar o teu material em resumos, flashcards, quizzes e guiões de vídeo.',
            ],
          },
          limits: {
            title: 'Onde pode errar',
            body: ['O resultado da IA pode:'],
            bullets: [
              'Conter erros factuais, sobretudo em cálculos, datas e números',
              'Falhar detalhes do teu programa ou entidade de exames (WAEC, SAT, GCSE…)',
              'Interpretar mal letra manuscrita, fotos desfocadas ou diagramas complexos',
              'Não saber de acontecimentos muito recentes ou de mudanças no programa',
              'Parecer confiante mesmo quando está errada',
            ],
          },
          use: {
            title: 'Como a usar bem',
            bullets: [
              'Confirma os factos, fórmulas e respostas principais no teu manual ou com o teu professor',
              'Pede ao tutor que mostre o raciocínio passo a passo',
              'Usa os quizzes para testar o que percebeste, não como respostas oficiais de exame',
              'Não confies no Knowzone para conselhos médicos, jurídicos ou de segurança',
            ],
          },
          exams: {
            title: 'Exames e honestidade',
            body: [
              'O Knowzone serve para aprender. Usá-lo durante um exame ou teste onde isso não é permitido viola os nossos termos e as regras da tua escola.',
            ],
          },
          safety: {
            title: 'Filtros de segurança',
            body: [
              'Usamos filtros para manter as respostas adequadas à idade e dentro do tema, mas nenhum filtro é perfeito. Se vires algo inadequado, denuncia logo.',
            ],
          },
          improve: {
            title: 'Os teus dados e a IA',
            body: [
              'Os teus ficheiros são usados para criar o teu material de estudo. Só são usados para melhorar a IA do Knowzone se ligares essa opção em Definições → Privacidade.',
            ],
          },
        },
      },
    },
  },
  copyright: {
    eyebrow: 'LEGAL',
    title: 'Direitos de autor',
    steps: [
      'Envia uma notificação com os dados abaixo',
      'Analisamo-la em 3 dias úteis e removemos o material que viole direitos',
      'Se foi um utilizador a partilhá-lo, é avisado e pode enviar uma contranotificação se achar que estamos enganados',
      'As contas que violam direitos repetidamente são suspensas',
    ],
    sendError: 'Não foi possível enviar a tua notificação. Tenta novamente.',
    receivedTitle: 'Notificação recebida',
    receivedBody: 'Referência {{reference}}. Vamos analisá-la em 3 dias úteis e responder para {{email}}.',
    intro:
      'Respeitamos o trabalho dos criadores. Os estudantes só devem carregar material que estão autorizados a usar. Se és dono de conteúdo que aparece no Knowzone sem autorização, diz-nos aqui.',
    howItWorks: 'Como funciona',
    privateNote:
      'Os apontamentos e ficheiros que os estudantes carregam para o seu próprio estudo são privados e não são publicados para outras pessoas.',
    sendTitle: 'Enviar uma notificação',
    name: 'O teu nome completo',
    email: 'Email',
    organisation: 'Organização (opcional)',
    organisationPlaceholder: 'Editora, escola, empresa',
    work: 'O teu trabalho',
    workPlaceholder: 'Descreve o trabalho original, ex.: título do livro, edição e páginas, ou um link para ele',
    location: 'Onde aparece no Knowzone',
    locationPlaceholder: 'Título do vídeo ou curso, um link, ou onde o viste',
    statementLabel: 'Declaração de boa-fé',
    statement:
      'Declaro de boa-fé que esta utilização não está autorizada pelo titular nem pela lei, e que a informação desta notificação é exata. Sou o titular ou estou autorizado a agir em seu nome.',
    send: 'Enviar notificação',
    footer:
      'Conteúdo errado ou nocivo que não tem a ver com direitos de autor? Usa antes Denunciar conteúdo no Centro de ajuda.',
  },
  accountStatus: {
    eyebrow: 'CONTA',
    title: 'Estado da conta',
    appealError: 'Não foi possível enviar o teu recurso',
    goodTitle: 'A tua conta está em ordem',
    goodBody:
      'Sem avisos, restrições nem suspensões. Obrigado por ajudares a manter o Knowzone um ótimo lugar para aprender.',
    backToLearning: 'Voltar a aprender',
    suspendedTitle: 'A tua conta está suspensa',
    limitedTitle: 'Algumas funcionalidades estão limitadas',
    suspendedUntil: 'Suspensa até {{date}}. Depois disso, tudo volta automaticamente.',
    limitedUntil: 'Limitada até {{date}}. Depois disso, tudo volta automaticamente.',
    suspendedReview: 'Até a nossa equipa a analisar. Podes recorrer abaixo.',
    limitedReview: 'Até a nossa equipa a analisar. Podes continuar a aprender normalmente.',
    why: 'PORQUÊ',
    decision: 'Decisão tomada a {{date}} ao abrigo das nossas Regras da Comunidade.',
    cantWhileLimited: 'ENQUANTO ESTIVERES LIMITADO NÃO PODES',
    limits: {
      leaderboards: 'Aparecer nas classificações',
      battles: 'Começar batalhas de quiz com amigos',
      invites: 'Enviar convites e links de convite',
      sharing: 'Partilhar vídeos e pacotes de estudo',
    },
    stillWorks: 'As lições, o tutor de IA, os pacotes de estudo e o teu progresso funcionam normalmente',
    canStillDo: 'O QUE AINDA PODES FAZER',
    canDo: [
      'Recorrer da decisão',
      'Contactar o apoio',
      'Descarregar os teus dados',
      'O teu progresso, XP e certificados estão guardados em segurança',
    ],
    appealPending: 'Recurso em análise',
    appealRejected: 'Recurso não aceite',
    appealPendingBody: 'Enviado a {{date}}. Um moderador diferente vai analisá-lo em 3 dias úteis.',
    appealRejectedBody: 'A decisão original mantém-se. Contacta o apoio se alguma coisa tiver mudado.',
    viewAppeal: 'Ver recurso {{id}}',
    appealTitle: 'Recorrer desta decisão',
    appealIntro: 'Explica porque achas que é um erro, ou o que mudou. Um moderador diferente vai analisá-lo.',
    appealLabel: 'O teu recurso',
    sendAppeal: 'Enviar recurso',
    continue: 'Continuar para o Knowzone',
    helpCentre: 'Centro de ajuda',
    downloadData: 'Descarregar os meus dados',
    logOut: 'Terminar sessão',
  },
};

export default help;
