import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/**
 * Relógio compartilhado pelas telas do pátio: a permanência e o valor a pagar
 * são derivados de `entryAt` → agora, então precisam de um tique periódico.
 */
@Injectable({ providedIn: 'root' })
export class ClockService {
  readonly now = signal(Date.now());

  constructor() {
    const id = setInterval(() => this.now.set(Date.now()), 30000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
}
