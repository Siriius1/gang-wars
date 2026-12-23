// Grade espacial: divide o mapa em quadrados e guarda quem está em cada um.
// Para achar os vizinhos de um boneco, basta olhar os quadrados em volta, em
// vez de comparar com todos os bonecos do jogo. Sem limite de bonecos, isso
// é o que separa um jogo fluido de um que trava com algumas centenas.

type Positioned = { x: number; y: number };

export class SpatialGrid<T extends Positioned> {
  private readonly cellSize: number;
  private readonly cells = new Map<number, T[]>();

  constructor(cellSize: number) {
    this.cellSize = cellSize;
  }

  insert(item: T): void {
    const key = this.key(this.cell(item.x), this.cell(item.y));
    const bucket = this.cells.get(key);
    if (bucket) bucket.push(item);
    else this.cells.set(key, [item]);
  }

  /**
   * Itens a até radius de (x, y), na ordem em que foram inseridos em cada
   * quadrado. Com `found`, soma os achados a essa lista em vez de criar outra.
   */
  query(x: number, y: number, radius: number, found: T[] = []): T[] {
    if (this.cells.size === 0) return found;
    const radiusSq = radius * radius;
    const x0 = this.cell(x - radius);
    const x1 = this.cell(x + radius);
    const y0 = this.cell(y - radius);
    const y1 = this.cell(y + radius);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const bucket = this.cells.get(this.key(cx, cy));
        if (!bucket) continue;
        for (const item of bucket) {
          const dx = item.x - x;
          const dy = item.y - y;
          if (dx * dx + dy * dy <= radiusSq) found.push(item);
        }
      }
    }
    return found;
  }

  private cell(value: number): number {
    return Math.floor(value / this.cellSize);
  }

  private key(cx: number, cy: number): number {
    // Junta as duas coordenadas num número só. O deslocamento aceita
    // quadrados negativos (ponto um pouco fora do mapa).
    return (cx + 32768) * 65536 + (cy + 32768);
  }
}
