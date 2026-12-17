/** Every text the player reads. Copy this file to add a language. */
export default {
  notes: {
    mourners: {
      title: 'REGULAMENTO DO CEMITÉRIO',
      body: 'É proibido visitar sem lanterna. Mantenha a luz sobre as carpideiras até se afastar. Não vire as costas para nenhuma delas. A administração não se responsabiliza por quem correr.',
      signature: 'A administração',
    },
    digger: {
      title: 'CADERNO DO COVEIRO',
      body: 'A família pagou doze mulheres para chorar no enterro e proibiu que parassem. Choraram até virar pedra. Vela acesa segura todas por perto, mas dura pouco. Contei as estátuas hoje cedo. Contei de novo agora. Tem uma a mais.',
      signature: 'Última página',
    },
    rules: {
      title: 'REGRAS DA CASA',
      body: 'A Governanta perdeu a visão e não perdoa barulho. Ande pelo tapete. Não corra. Não mexa nas portas enquanto a casa estiver em silêncio. Quem quebrou a louça da sala de jantar vai catar caco por caco.',
      signature: 'A Senhora',
    },
    maid: {
      title: 'BILHETE DA COPEIRA',
      body: 'Parada e quieta ela passa reto, a não ser que esbarre em você. Quando os relógios batem ela não escuta mais nada. E se a vitrola tocar, ela larga tudo e vai ouvir até o disco acabar.',
      signature: 'Queime depois de ler',
    },
    warning: {
      title: 'AVISO À POPULAÇÃO',
      body: 'O serviço de iluminação foi suspenso. Não acenda lampiões, velas ou telas depois do anoitecer. Se encontrar um poste aceso, não fique perto dele.',
      signature: 'Prefeitura',
    },
    diary: {
      title: 'FOLHA DE CADERNO',
      body: 'Trinta anos acendendo estes postes, um por um. Trocaram tudo por luz elétrica e me mandaram para casa. Se eu não posso acender, então ninguém acende. Basta puxar uma alavanca nesta rua e eu venho.',
      signature: 'sem assinatura',
    },
    child: {
      title: 'BILHETE COM LETRA DE CRIANÇA',
      body: 'Quando ele chega perto a gente se esconde e tapa a boca. Dá para contar até sete. Depois do sete tem que respirar.',
      signature: '',
    },
    letter: {
      title: 'CARTA DA PREFEITURA',
      body: 'Aos doze acendedores de lampião: com a chegada da luz elétrica, seus serviços estão dispensados. Devolvam a vara, o casaco e a chave até o fim do mês. Não há vaga em outro setor.',
      signature: 'No verso, a lápis: ninguém devolveu nada.',
    },
    line3: {
      title: 'LINHA 3',
      body: 'O portão do fim da rua recebe energia dos três lampiões ligados pelo cabo. Ele só abre com os três acesos ao mesmo tempo. O lampião ao lado deste quadro não faz parte da linha.',
      signature: 'Manutenção',
    },
  },
  messages: {
    inside: 'Tem tapete novo no chão. Alguém ainda cuida desta casa.',
    creak: 'A madeira range. O tapete não.',
    blind: 'Ela não vê a lanterna. Ela escuta.',
    glass: 'Louça quebrada no chão. Por cima das mesas.',
    shelves: 'Breu. A chave deve estar em cima das estantes.',
    libraryKey: 'Peguei. Ela não alcança aqui em cima.',
    sisters: 'São duas governantas. Uma vitrola só.',
    midnight: 'MEIA-NOITE. ELAS OUVIRAM. CORRE.',
    snow: 'Lá fora está nevando. Em que mês a gente está?',
    quiet: 'Nenhum poste aqui. Nenhum barulho também.',
    turned: 'Aquela estátua estava chorando. Agora está olhando pra mim.',
    crank: 'Manivela. Vou precisar das duas mãos, e de guardar o celular.',
    both: 'Uma na frente, outra atrás. Elas só andam quando eu não ilumino.',
    coffins: 'São caixões. Não fica parada em cima.',
    listen: 'Não dá pra ver. Dá pra ouvir a pedra arrastando.',
    all: 'O sino acordou todas.',
    mansion: 'Tem uma luz acesa na mansão.',
    bus: 'Não desce do ônibus.',
    lights: 'Ele está apagando a cidade. Rua por rua.',
    marks: 'Riscaram a parede toda. Só aparece com a luz. Quem fez isso?',
    dark: 'Aqui não dá pra ver nada. Acendo, decoro o caminho, apago.',
    below: 'Olha para baixo. Devagar.',
    bait: 'Ele vem na luz. Usa isso.',
    cover: 'Ele não enxerga através do bonde. Nem eu.',
    two: 'São dois.',
    line3: 'Três lampiões, um portão. Preciso dele bem longe.',
    run: 'CORRE.',
    ending: 'Agora apaga a lanterna.',
  },
  prompts: {
    forceDoor: 'Segure para abrir',
    playRecord: 'Tocar o disco',
    takeCrank: 'Pegar a manivela',
    missingCrank: 'Falta a manivela',
    turnWinch: 'Segure para girar',
    lightCandles: 'Acender as velas',
    read: 'Ler',
    takeFuse: 'Pegar o fusível',
    placeFuse: 'Encaixar o fusível',
    missingFuse: 'Falta um fusível',
    takeKey: 'Pegar a chave',
    openGate: 'Abrir o portão',
    locked: 'Trancado',
    noPower: 'Sem energia',
    lightLamp: 'Acender o poste',
  },
  hints: {
    libraryKey: 'Trancada. A chave fica em cima das estantes, longe das crianças.',
    crank: 'Falta a manivela. O coveiro deixava as ferramentas em cima das gavetas.',
    fuse: 'Deve ter um fusível por aqui. Aquele telhado tem fiação.',
    key: 'Trancado a chave. O zelador guardava tudo no telhado da farmácia.',
    line3: 'O portão precisa dos três lampiões do cabo acesos ao mesmo tempo.',
    keyboard: 'Setas andam · Shift corre · Espaço pula · ↑ ↓ escadas · ↓ esconde · F lanterna · E usa',
    touch: 'Pular também sobe escadas e beiradas. Esconder funciona atrás de lixeiras e moitas.',
  },
  endings: {
    town: { title: 'Fim da fase 1', body: 'O portão do cemitério fechou atrás de você.' },
    cemetery: { title: 'Fim da fase 2', body: 'As carpideiras pararam no portão. A mansão está acesa.' },
    mansion: { title: 'Fim da fase 3', body: 'A porta bateu atrás de você. Lá fora só tem neve.' },
  },
  objectives: {
    enterMansion: 'Entre na mansão',
    openDoor: 'Abra a porta do fim do corredor',
    crossDining: 'Atravesse a sala de jantar',
    findLibraryKey: 'Ache a chave da biblioteca',
    openLibrary: 'Abra a porta da biblioteca',
    lastDoor: 'Abra a última porta',
    enterCemetery: 'Atravesse o cemitério',
    findCrank: 'Ache a manivela do portão',
    useCrank: 'Abra o portão com a manivela',
    crossSwamp: 'Atravesse o pântano',
    secondWinch: 'Abra o portão da capela',
    follow: 'Siga a rua',
    findFuse: 'Ache um fusível para o portão',
    placeFuse: 'Leve o fusível ao quadro de luz',
    findKey: 'Ache a chave do segundo portão',
    openGate: 'Abra o segundo portão',
    onward: 'Siga em frente',
    crossYard: 'Atravesse o pátio dos bondes',
    line3: 'Acenda os três lampiões do cabo ao mesmo tempo',
    rooftops: 'Atravesse pelos telhados',
    run: 'Corra',
  },
  ui: {
    loading: (done, total) => `Carregando ${done} de ${total}`,
    loadError: 'Uma imagem não carregou. Recarregue a página.',
    soundOn: 'Ligar som',
    soundOff: 'Desligar som',
    result(seconds, faints, marks, totalMarks) {
      const minutes = Math.floor(seconds / 60);
      const rest = String(Math.floor(seconds % 60)).padStart(2, '0');
      const falls =
        faints === 0
          ? 'Você não caiu nenhuma vez.'
          : faints === 1
            ? 'Você caiu 1 vez.'
            : `Você caiu ${faints} vezes.`;
      const found = totalMarks ? ` Marcas encontradas: ${marks} de ${totalMarks}.` : '';
      return `Tempo: ${minutes} min ${rest} s. ${falls}${found}`;
    },
  },
};
