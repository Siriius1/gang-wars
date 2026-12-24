// Um relógio que o navegador não desacelera. Numa aba escondida, os timers da
// página caem para 1 vez por segundo (ou menos); os de um worker, não.

setInterval(() => postMessage(0), 50);
