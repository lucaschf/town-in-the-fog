/** Every text the player reads. Copy this file to add a language. */
export default {
  notes: {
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
    fuse: 'Deve ter um fusível por aqui. Aquele telhado tem fiação.',
    key: 'Trancado a chave. O zelador guardava tudo no telhado da farmácia.',
    line3: 'O portão precisa dos três lampiões do cabo acesos ao mesmo tempo.',
    keyboard: 'Setas andam · Shift corre · Espaço pula · ↑ ↓ escadas · ↓ esconde · F lanterna · E usa',
    touch: 'Pular também sobe escadas e beiradas. Esconder funciona atrás de lixeiras e moitas.',
  },
  objectives: {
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
          ? 'Ele não te pegou nenhuma vez.'
          : faints === 1
            ? 'Você caiu 1 vez.'
            : `Você caiu ${faints} vezes.`;
      return `Tempo: ${minutes} min ${rest} s. ${falls} Marcas encontradas: ${marks} de ${totalMarks}.`;
    },
  },
};
