import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { ModalComponent } from '@app/components/ui/modal.component';
import { TabsComponent, TabItem } from '@app/components/ui/tabs.component';
import { KpiCardComponent } from '@app/components/pk/kpi-card.component';
import { PlateTagComponent } from '@app/components/pk/plate-tag.component';
import { NoteTextComponent } from '@app/components/pk/note-text.component';
import { ParkingService } from '@app/core/services/parking.service';
import { DeskService } from '@app/core/services/desk.service';
import { UiService } from '@app/core/services/ui.service';
import {
  CASH_METHODS,
  cashSummary,
  closedTickets,
  lotById,
  movesOfDay,
  revenueOfDay,
  revenueSeries,
  ticketById,
} from '@app/core/data/query';
import { formatCurrency, formatTime } from '@app/lib/format';
import { METHOD_ICON } from '@app/lib/parking';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { usePageTitle } from '@app/core/page-title';
import type { CashKind, PayMethod } from '@app/core/data/types';

@Component({
  selector: 'app-cash-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    IconComponent,
    EmptyStateComponent,
    ModalComponent,
    TabsComponent,
    KpiCardComponent,
    PlateTagComponent,
    NoteTextComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('cash.title')" [subtitle]="t('cash.subtitle', { lot: lotName() })">
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            (click)="openMove('sangria')"
            class="flex h-11 items-center gap-2 rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:border-error-500 hover:text-error-500"
          >
            <app-icon name="arrow-down" [size]="16" />
            {{ t('cash.withdrawal') }}
          </button>
          <button
            type="button"
            (click)="openMove('ajuste')"
            class="flex h-11 items-center gap-2 rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:border-brand-500 hover:text-brand-600"
          >
            <app-icon name="sliders" [size]="16" />
            {{ t('cash.adjust') }}
          </button>
        </div>
      </app-page-header>

      <div class="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <app-kpi-card
          [title]="t('cash.kpi.received')"
          [value]="money(summary().received)"
          [hint]="t(pl('cash.kpi.receivedHint', summary().ticketsPaid), { count: summary().ticketsPaid })"
          icon="banknote"
          accent="success"
        />
        <app-kpi-card
          [title]="t('cash.kpi.withdrawals')"
          [value]="money(abs(summary().withdrawals))"
          [hint]="t('cash.kpi.withdrawalsHint')"
          icon="arrow-down"
          accent="error"
        />
        <app-kpi-card
          [title]="t('cash.kpi.balance')"
          [value]="money(summary().balance)"
          [hint]="t('cash.kpi.balanceHint')"
          icon="cash-register"
          accent="brand"
        />
        <app-kpi-card
          [title]="t('cash.kpi.subscriberExits')"
          [value]="summary().subscriberExits"
          [hint]="t('cash.kpi.subscriberExitsHint')"
          icon="ticket"
          accent="info"
        />
      </div>

      <div class="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div class="min-w-0">
          <app-tabs [tabs]="tabs(t)" [value]="tab()" (onChange)="tab.set($event)">
            @if (tab() === 0) {
              <!-- Movimentos do dia -->
              <div class="surface-card overflow-hidden rounded-2xl border">
                @if (todayMoves().length === 0) {
                  <app-empty-state
                    icon="cash-register"
                    [title]="t('cash.emptyTitle')"
                    [description]="t('cash.emptyDesc')"
                  />
                } @else {
                  <div class="overflow-x-auto">
                    <table class="w-full min-w-[34rem] text-left text-sm">
                      <thead>
                        <tr class="border-b border-themed text-xs text-muted uppercase">
                          <th class="px-4 py-3 font-medium">{{ t('cash.time') }}</th>
                          <th class="px-4 py-3 font-medium">{{ t('cash.kind') }}</th>
                          <th class="px-4 py-3 font-medium">{{ t('cash.method') }}</th>
                          <th class="px-4 py-3 font-medium">{{ t('cash.origin') }}</th>
                          <th class="px-4 py-3 text-right font-medium">{{ t('cash.amount') }}</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (row of moveRows(); track row.move.id) {
                          <tr class="border-b border-themed last:border-0">
                            <td class="px-4 py-3 text-body">{{ row.time }}</td>
                            <td class="px-4 py-3">
                              <span
                                [class]="
                                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ' +
                                  kindClass(row.move.kind)
                                "
                              >
                                {{ t('cash.kinds.' + row.move.kind) }}
                              </span>
                            </td>
                            <td class="px-4 py-3">
                              <span class="inline-flex items-center gap-1.5 text-body">
                                <app-icon [name]="methodIcon(row.move.method)" [size]="15" class="text-muted" />
                                {{ t('payMethod.' + row.move.method) }}
                              </span>
                            </td>
                            <td class="px-4 py-3">
                              @if (row.plate) {
                                <app-plate-tag [plate]="row.plate" size="sm" />
                              } @else {
                                <span class="text-xs text-muted">
                                  <app-note-text [note]="row.move.note" scope="cash" />
                                </span>
                              }
                            </td>
                            <td
                              [class]="
                                'px-4 py-3 text-right font-mono font-medium ' +
                                (row.move.amount < 0 ? 'text-error-500' : 'text-heading')
                              "
                            >
                              {{ money(row.move.amount) }}
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
              </div>
            } @else {
              <!-- Histórico -->
              <div class="surface-card overflow-hidden rounded-2xl border">
                <div class="overflow-x-auto">
                  <table class="w-full min-w-[24rem] text-left text-sm">
                    <thead>
                      <tr class="border-b border-themed text-xs text-muted uppercase">
                        <th class="px-4 py-3 font-medium">{{ t('cash.day') }}</th>
                        <th class="px-4 py-3 text-right font-medium">{{ t('cash.dayRevenue') }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (point of history(); track point.label; let i = $index) {
                        <tr class="border-b border-themed last:border-0">
                          <td class="px-4 py-3 text-body">
                            {{ point.label }}
                            @if (i === 0) {
                              <span
                                class="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-600 dark:bg-brand-500/15 dark:text-brand-400"
                              >
                                {{ t('cash.today') }}
                              </span>
                            }
                          </td>
                          <td class="px-4 py-3 text-right font-mono text-heading">{{ money(point.value) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            }
          </app-tabs>
        </div>

        <!-- ---------------- Fechamento ---------------- -->
        <aside class="surface-card min-w-0 self-start rounded-2xl border p-5 shadow-theme-sm">
          <h2 class="text-base font-semibold text-heading">{{ t('cash.closingTitle') }}</h2>
          <p class="mt-1 mb-4 text-xs text-muted">{{ t('cash.closingSubtitle') }}</p>

          <ul class="divide-y divide-themed rounded-xl border border-themed">
            @for (row of summary().rows; track row.method) {
              <li class="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span class="inline-flex min-w-0 items-center gap-2 text-sm text-body">
                  <app-icon [name]="methodIcon(row.method)" [size]="15" class="shrink-0 text-muted" />
                  <span class="truncate">{{ t('payMethod.' + row.method) }}</span>
                  <span class="shrink-0 text-xs text-muted">({{ row.count }})</span>
                </span>
                <span class="shrink-0 font-mono text-sm text-heading">{{ money(row.amount) }}</span>
              </li>
            }
          </ul>

          <dl class="mt-4 space-y-2 text-sm">
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('cash.kpi.received') }}</dt>
              <dd class="font-mono text-heading">{{ money(summary().received) }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('cash.kinds.sangria') }}</dt>
              <dd class="font-mono text-error-500">{{ money(summary().withdrawals) }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('cash.kinds.ajuste') }}</dt>
              <dd class="font-mono text-heading">{{ money(summary().adjustments) }}</dd>
            </div>
          </dl>

          <div class="mt-4 flex items-end justify-between gap-3 rounded-xl bg-gray-50 px-3.5 py-3 dark:bg-gray-800/60">
            <span class="min-w-0 text-sm text-muted">{{ t('cash.kpi.balance') }}</span>
            <span class="shrink-0 text-title-sm font-bold text-heading">{{ money(summary().balance) }}</span>
          </div>

          <p class="mt-3 text-[11px] text-muted">{{ t('cash.closingFormula') }}</p>

          <p class="mt-3 text-xs text-muted">
            {{ t(pl('cash.subscriberNote', summary().subscriberExits), { count: summary().subscriberExits }) }}
          </p>

          <button
            type="button"
            (click)="closeCash()"
            [disabled]="closed()"
            class="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-500 text-sm font-medium text-white transition hover:bg-brand-600 disabled:opacity-50"
          >
            <app-icon [name]="closed() ? 'check-circle' : 'printer'" [size]="18" />
            {{ closed() ? t('cash.closedLabel') : t('cash.closeCta') }}
          </button>

          <p class="mt-3 text-center text-[11px] text-muted">
            {{ t('cash.dayRevenueLabel', { value: money(dayRevenue()) }) }}
          </p>
        </aside>
      </div>

      <!-- ---------------- Sangria / ajuste ---------------- -->
      <app-modal
        [open]="moveKind() !== null"
        (closed)="moveKind.set(null)"
        [title]="moveKind() === 'sangria' ? t('cash.withdrawalTitle') : t('cash.adjustTitle')"
        [subtitle]="moveKind() === 'sangria' ? t('cash.withdrawalSubtitle') : t('cash.adjustSubtitle')"
        [hasFooter]="true"
      >
        <div class="space-y-4">
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('cash.amount') }}</span>
            <input
              [ngModel]="amount()"
              (ngModelChange)="amount.set($event)"
              inputmode="decimal"
              placeholder="0,00"
              class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 font-mono text-sm text-body"
            />
            <span class="mt-1 block text-xs text-muted">
              {{ moveKind() === 'sangria' ? t('cash.withdrawalHint') : t('cash.adjustHint') }}
            </span>
          </label>

          <div>
            <span class="mb-2 block text-sm font-medium text-heading">{{ t('cash.method') }}</span>
            <div class="grid grid-cols-2 gap-2">
              @for (m of cashMethods; track m) {
                <button
                  type="button"
                  (click)="method.set(m)"
                  [class]="
                    'flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ' +
                    (method() === m
                      ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400'
                      : 'border-themed text-muted hover:border-brand-300')
                  "
                >
                  <app-icon [name]="methodIcon(m)" [size]="15" />
                  <span class="truncate">{{ t('payMethod.' + m) }}</span>
                </button>
              }
            </div>
          </div>

          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('cash.note') }}</span>
            <input
              [ngModel]="note()"
              (ngModelChange)="note.set($event)"
              [placeholder]="t('cash.notePlaceholder')"
              class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
            />
          </label>
        </div>

        <ng-container modalFooter>
          <button
            type="button"
            (click)="moveKind.set(null)"
            class="rounded-lg border border-themed px-4 py-2 text-sm font-medium text-body transition hover:text-heading"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            (click)="submitMove()"
            class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
          >
            {{ t('common.confirm') }}
          </button>
        </ng-container>
      </app-modal>
    </div>
  `,
})
export class CashPageComponent {
  private parking = inject(ParkingService);
  private desk = inject(DeskService);
  private ui = inject(UiService);
  private transloco = inject(TranslocoService);
  private lang = activeLang();

  protected pl = usePlural();
  protected readonly cashMethods = CASH_METHODS;
  protected readonly abs = Math.abs;

  protected readonly tab = signal(0);
  protected readonly moveKind = signal<CashKind | null>(null);
  protected readonly amount = signal('');
  protected readonly method = signal<PayMethod>('dinheiro');
  protected readonly note = signal('');
  protected readonly closed = signal(false);

  constructor() {
    usePageTitle('cash.title');
  }

  protected money = (value: number) => formatCurrency(value, this.lang());
  protected methodIcon = (method: PayMethod) => METHOD_ICON[method];

  protected tabs(t: (key: string) => string): TabItem[] {
    return [
      { label: t('cash.tabToday'), icon: 'list' },
      { label: t('cash.tabHistory'), icon: 'clock' },
    ];
  }

  protected readonly lotName = computed(() => lotById(this.parking.lots(), this.desk.lotId())?.name ?? '');

  protected readonly todayMoves = computed(() => movesOfDay(this.parking.cash(), this.desk.lotId()));

  protected readonly summary = computed(() =>
    cashSummary(this.todayMoves(), closedTickets(this.parking.tickets(), this.desk.lotId()))
  );

  protected readonly history = computed(() =>
    revenueSeries(this.parking.tickets(), this.desk.lotId(), 7).reverse()
  );

  protected readonly dayRevenue = computed(() => revenueOfDay(this.parking.tickets(), this.desk.lotId()));

  protected readonly moveRows = computed(() => {
    const lang = this.lang();
    const tickets = this.parking.tickets();
    return this.todayMoves().map((move) => ({
      move,
      time: formatTime(move.at, lang),
      plate: move.ticketId ? (ticketById(tickets, move.ticketId)?.plate ?? '') : '',
    }));
  });

  protected kindClass(kind: CashKind) {
    if (kind === 'entrada') return 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-500';
    if (kind === 'sangria') return 'bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500';
    return 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-500';
  }

  protected openMove(kind: CashKind) {
    this.moveKind.set(kind);
    this.method.set('dinheiro');
  }

  protected submitMove() {
    const value = Number(this.amount().replace(',', '.'));
    if (!Number.isFinite(value) || value === 0) {
      this.ui.notifyError(this.transloco.translate('cash.invalidAmount'));
      return;
    }
    const kind = this.moveKind() ?? 'sangria';
    this.parking.addCashMove({
      lotId: this.desk.lotId(),
      kind,
      amount: value,
      method: this.method(),
      note: this.note(),
    });
    this.ui.notifySuccess(
      kind === 'sangria'
        ? this.transloco.translate('cash.withdrawalDone', { value: this.money(Math.abs(value)) })
        : this.transloco.translate('cash.adjustDone')
    );
    this.moveKind.set(null);
    this.amount.set('');
    this.note.set('');
  }

  protected closeCash() {
    this.closed.set(true);
    this.ui.notifySuccess(this.transloco.translate('cash.closedToast', { value: this.money(this.summary().balance) }));
  }
}
