import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { ModalComponent } from '@app/components/ui/modal.component';
import { PaginationComponent } from '@app/components/ui/pagination.component';
import { FilterBarComponent } from '@app/components/ui/filter-bar.component';
import { FilterSelectComponent } from '@app/components/ui/filter-select.component';
import { SwitchToggleComponent } from '@app/components/ui/switch-toggle.component';
import { KpiCardComponent } from '@app/components/pk/kpi-card.component';
import { PlateTagComponent } from '@app/components/pk/plate-tag.component';
import { StatusPillComponent } from '@app/components/pk/status-pill.component';
import { VehicleTagComponent } from '@app/components/pk/vehicle-tag.component';
import { ParkingService } from '@app/core/services/parking.service';
import { DeskService } from '@app/core/services/desk.service';
import { UiService } from '@app/core/services/ui.service';
import {
  CASH_METHODS,
  effectiveState,
  isValidPlate,
  lotById,
  normalizePlate,
  pendingSubscribers,
  spotsOfLot,
  subscriberStatus,
  type SubscriberStatus,
} from '@app/core/data/query';
import { formatCurrency, formatDate } from '@app/lib/format';
import { METHOD_ICON, VEHICLE_TYPES } from '@app/lib/parking';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { usePageTitle } from '@app/core/page-title';
import type { PayMethod, Subscriber, SubscriberPlan, VehicleType } from '@app/core/data/types';

const PLANS: SubscriberPlan[] = ['mensal', 'trimestral', 'vaga-fixa'];
const STATUSES: SubscriberStatus[] = ['em-dia', 'a-vencer', 'vencido', 'inativo'];
const PER_PAGE = 8;

interface FormState {
  id: number | null;
  name: string;
  document: string;
  phone: string;
  plate: string;
  type: VehicleType;
  plan: SubscriberPlan;
  spotId: number | null;
  price: number;
  dueDay: number;
  active: boolean;
}

const EMPTY_FORM: FormState = {
  id: null,
  name: '',
  document: '',
  phone: '',
  plate: '',
  type: 'carro',
  plan: 'mensal',
  spotId: null,
  price: 340,
  dueDay: 10,
  active: true,
};

@Component({
  selector: 'app-subscribers-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    IconComponent,
    EmptyStateComponent,
    ModalComponent,
    PaginationComponent,
    FilterBarComponent,
    FilterSelectComponent,
    SwitchToggleComponent,
    KpiCardComponent,
    PlateTagComponent,
    StatusPillComponent,
    VehicleTagComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('subscribers.title')" [subtitle]="t('subscribers.subtitle', { lot: lotName() })">
        <button
          type="button"
          (click)="openCreate()"
          class="flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600"
        >
          <app-icon name="plus" [size]="18" />
          {{ t('subscribers.new') }}
        </button>
      </app-page-header>

      <div class="mb-6 grid gap-4 sm:grid-cols-3">
        <app-kpi-card [title]="t('subscribers.kpi.active')" [value]="activeCount()" icon="users" />
        <app-kpi-card
          [title]="t('subscribers.kpi.pending')"
          [value]="pending().length"
          [hint]="t('subscribers.kpi.pendingHint')"
          icon="alert-triangle"
          [accent]="pending().length > 0 ? 'warning' : 'success'"
        />
        <app-kpi-card
          [title]="t('subscribers.kpi.monthly')"
          [value]="money(monthlyTotal())"
          [hint]="t('subscribers.kpi.monthlyHint')"
          icon="banknote"
          accent="info"
        />
      </div>

      <app-filter-bar
        [search]="term()"
        (searchChange)="onTerm($event)"
        [searchPlaceholder]="t('subscribers.searchPlaceholder')"
      >
        <app-filter-select [value]="planFilter()" (valueChange)="onPlan($event)" [label]="t('subscribers.plan')">
          <option value="todos">{{ t('common.all') }}</option>
          @for (p of plans; track p) {
            <option [value]="p">{{ t('plans.planNames.' + p) }}</option>
          }
        </app-filter-select>
        <app-filter-select [value]="statusFilter()" (valueChange)="onStatus($event)" [label]="t('subscribers.status')">
          <option value="todos">{{ t('common.all') }}</option>
          @for (s of statuses; track s) {
            <option [value]="s">{{ t('subscriberStatus.' + s) }}</option>
          }
        </app-filter-select>
      </app-filter-bar>

      @if (filtered().length === 0) {
        <div class="surface-card rounded-2xl border">
          <app-empty-state
            icon="users"
            [title]="t('subscribers.emptyTitle')"
            [description]="t('subscribers.emptyDesc')"
            [hasAction]="true"
          >
            <button
              type="button"
              (click)="clearFilters()"
              class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
            >
              {{ t('common.clearFilters') }}
            </button>
          </app-empty-state>
        </div>
      } @else {
        <div class="surface-card overflow-hidden rounded-2xl border">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[52rem] text-left text-sm">
              <thead>
                <tr class="border-b border-themed text-xs text-muted uppercase">
                  <th class="px-4 py-3 font-medium">{{ t('subscribers.name') }}</th>
                  <th class="px-4 py-3 font-medium">{{ t('subscribers.vehicle') }}</th>
                  <th class="px-4 py-3 font-medium">{{ t('subscribers.plan') }}</th>
                  <th class="px-4 py-3 font-medium">{{ t('subscribers.due') }}</th>
                  <th class="px-4 py-3 font-medium">{{ t('subscribers.price') }}</th>
                  <th class="px-4 py-3 font-medium">{{ t('subscribers.status') }}</th>
                  <th class="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows(); track row.sub.id) {
                  <tr class="border-b border-themed last:border-0">
                    <td class="px-4 py-3">
                      <p class="font-medium text-heading">{{ row.sub.name }}</p>
                      <p class="truncate text-xs text-muted">{{ row.sub.phone }}</p>
                    </td>
                    <td class="px-4 py-3">
                      <app-plate-tag [plate]="row.sub.plate" size="sm" />
                      <div class="mt-1"><app-vehicle-tag [type]="row.sub.type" /></div>
                    </td>
                    <td class="px-4 py-3 text-body">
                      {{ t('plans.planNames.' + row.sub.plan) }}
                      @if (row.spotCode) {
                        <span class="block text-xs text-muted">{{ t('map.spotTitle', { code: row.spotCode }) }}</span>
                      }
                    </td>
                    <td class="px-4 py-3 text-body">
                      {{ t('subscribers.dueDay', { day: row.sub.dueDay }) }}
                      <span class="block text-xs text-muted">{{ t('subscribers.since', { date: row.since }) }}</span>
                    </td>
                    <td class="px-4 py-3 font-medium text-heading">{{ money(row.sub.price) }}</td>
                    <td class="px-4 py-3"><app-status-pill [status]="row.status" /></td>
                    <td class="px-4 py-3">
                      <div class="flex items-center justify-end gap-1.5">
                        @if (row.status !== 'em-dia' && row.status !== 'inativo') {
                          <button
                            type="button"
                            (click)="openCharge(row.sub)"
                            class="flex h-9 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-xs font-medium text-white transition hover:bg-brand-600"
                          >
                            <app-icon name="banknote" [size]="15" />
                            {{ t('subscribers.charge') }}
                          </button>
                        }
                        <button
                          type="button"
                          (click)="openEdit(row.sub)"
                          [title]="t('common.edit')"
                          [attr.aria-label]="t('common.edit')"
                          class="flex h-9 w-9 items-center justify-center rounded-lg border border-themed text-muted transition hover:text-brand-600"
                        >
                          <app-icon name="edit" [size]="15" />
                        </button>
                        <button
                          type="button"
                          (click)="removing.set(row.sub)"
                          [title]="t('common.delete')"
                          [attr.aria-label]="t('common.delete')"
                          class="flex h-9 w-9 items-center justify-center rounded-lg border border-themed text-muted transition hover:text-error-500"
                        >
                          <app-icon name="trash" [size]="15" />
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="mt-5">
          <app-pagination [page]="currentPage()" [totalPages]="totalPages()" (onChange)="page.set($event)" />
        </div>
      }

      <!-- ---------------- Formulário ---------------- -->
      <app-modal
        [open]="form() !== null"
        (closed)="form.set(null)"
        [title]="form()?.id ? t('subscribers.editTitle') : t('subscribers.newTitle')"
        [subtitle]="t('subscribers.formSubtitle')"
        size="lg"
        [hasFooter]="true"
      >
        @if (form(); as f) {
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="block sm:col-span-2">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('subscribers.name') }}</span>
              <input
                [ngModel]="f.name"
                (ngModelChange)="patchForm({ name: $event })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('subscribers.document') }}</span>
              <input
                [ngModel]="f.document"
                (ngModelChange)="patchForm({ document: $event })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('contact.phone') }}</span>
              <input
                [ngModel]="f.phone"
                (ngModelChange)="patchForm({ phone: $event })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('yard.plate') }}</span>
              <input
                [ngModel]="f.plate"
                maxlength="7"
                (ngModelChange)="patchForm({ plate: normalize($event) })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 font-mono text-sm tracking-widest text-body uppercase"
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('yard.vehicleType') }}</span>
              <select
                [ngModel]="f.type"
                (ngModelChange)="patchForm({ type: $event })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              >
                @for (vt of vehicleTypes; track vt) {
                  <option [value]="vt">{{ t('vehicle.' + vt) }}</option>
                }
              </select>
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('subscribers.plan') }}</span>
              <select
                [ngModel]="f.plan"
                (ngModelChange)="onPlanChange($event)"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              >
                @for (p of plans; track p) {
                  <option [value]="p">{{ t('plans.planNames.' + p) }}</option>
                }
              </select>
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('subscribers.price') }}</span>
              <input
                type="number"
                min="0"
                step="10"
                [ngModel]="f.price"
                (ngModelChange)="patchForm({ price: +$event })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('subscribers.dueLabel') }}</span>
              <input
                type="number"
                min="1"
                max="28"
                [ngModel]="f.dueDay"
                (ngModelChange)="patchForm({ dueDay: +$event })"
                class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
              />
            </label>
            @if (f.plan === 'vaga-fixa') {
              <label class="block sm:col-span-2">
                <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('subscribers.fixedSpot') }}</span>
                <select
                  [ngModel]="f.spotId ?? ''"
                  (ngModelChange)="patchForm({ spotId: $event ? +$event : null })"
                  class="focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
                >
                  <option value="">{{ t('subscribers.noFixedSpot') }}</option>
                  @for (s of availableSpots(); track s.id) {
                    <option [value]="s.id">{{ s.code }} — {{ t('vehicle.' + s.type) }}</option>
                  }
                </select>
              </label>
            }
            <div class="flex items-center justify-between gap-3 rounded-lg border border-themed px-3 py-2.5 sm:col-span-2">
              <span class="min-w-0 text-sm text-body">{{ t('subscribers.activeLabel') }}</span>
              <app-switch-toggle [checked]="f.active" (changed)="patchForm({ active: $event })" />
            </div>
            @if (formError()) {
              <p
                class="rounded-lg bg-error-50 px-3 py-2 text-sm text-error-600 sm:col-span-2 dark:bg-error-500/15 dark:text-error-500"
              >
                {{ formError() }}
              </p>
            }
          </div>
        }

        <ng-container modalFooter>
          <button
            type="button"
            (click)="form.set(null)"
            class="rounded-lg border border-themed px-4 py-2 text-sm font-medium text-body transition hover:text-heading"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            (click)="saveForm()"
            class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
          >
            {{ t('common.save') }}
          </button>
        </ng-container>
      </app-modal>

      <!-- ---------------- Cobrança ---------------- -->
      <app-modal
        [open]="charging() !== null"
        (closed)="charging.set(null)"
        [title]="t('subscribers.chargeTitle')"
        [subtitle]="charging() ? t('subscribers.chargeSubtitle', { name: charging()!.name }) : ''"
        [hasFooter]="true"
      >
        @if (charging(); as sub) {
          <div class="space-y-4">
            <div class="flex items-end justify-between gap-3 rounded-xl bg-gray-50 px-4 py-3 dark:bg-gray-800/60">
              <span class="text-sm text-muted">{{ t('subscribers.amountDue') }}</span>
              <span class="text-title-sm font-bold text-heading">{{ money(sub.price) }}</span>
            </div>
            <div>
              <span class="mb-2 block text-sm font-medium text-heading">{{ t('yard.method') }}</span>
              <div class="grid grid-cols-2 gap-2">
                @for (m of cashMethods; track m) {
                  <button
                    type="button"
                    (click)="chargeMethod.set(m)"
                    [class]="
                      'flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ' +
                      (chargeMethod() === m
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
            <p class="text-xs text-muted">{{ t('subscribers.chargeNote') }}</p>
          </div>
        }

        <ng-container modalFooter>
          <button
            type="button"
            (click)="charging.set(null)"
            class="rounded-lg border border-themed px-4 py-2 text-sm font-medium text-body transition hover:text-heading"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            (click)="confirmCharge()"
            class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
          >
            {{ t('subscribers.confirmCharge') }}
          </button>
        </ng-container>
      </app-modal>

      <!-- ---------------- Exclusão ---------------- -->
      <app-modal
        [open]="removing() !== null"
        (closed)="removing.set(null)"
        [title]="t('subscribers.removeTitle')"
        [subtitle]="removing() ? t('subscribers.removeSubtitle', { name: removing()!.name }) : ''"
        size="sm"
        [hasFooter]="true"
      >
        <p class="text-sm text-body">{{ t('subscribers.removeConfirm') }}</p>

        <ng-container modalFooter>
          <button
            type="button"
            (click)="removing.set(null)"
            class="rounded-lg border border-themed px-4 py-2 text-sm font-medium text-body transition hover:text-heading"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            (click)="confirmRemove()"
            class="rounded-lg bg-error-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-error-600"
          >
            {{ t('common.delete') }}
          </button>
        </ng-container>
      </app-modal>
    </div>
  `,
})
export class SubscribersPageComponent {
  private parking = inject(ParkingService);
  private desk = inject(DeskService);
  private ui = inject(UiService);
  private transloco = inject(TranslocoService);
  private lang = activeLang();

  protected pl = usePlural();
  protected readonly plans = PLANS;
  protected readonly statuses = STATUSES;
  protected readonly vehicleTypes = VEHICLE_TYPES;
  protected readonly cashMethods = CASH_METHODS;

  protected readonly term = signal('');
  protected readonly planFilter = signal('todos');
  protected readonly statusFilter = signal('todos');
  protected readonly page = signal(1);

  protected readonly form = signal<FormState | null>(null);
  protected readonly formError = signal('');
  protected readonly charging = signal<Subscriber | null>(null);
  protected readonly chargeMethod = signal<PayMethod>('pix');
  protected readonly removing = signal<Subscriber | null>(null);

  constructor() {
    usePageTitle('subscribers.title');
  }

  protected money = (value: number) => formatCurrency(value, this.lang());
  protected methodIcon = (method: PayMethod) => METHOD_ICON[method];
  protected normalize = (value: string) => normalizePlate(value);

  protected readonly lotName = computed(() => lotById(this.parking.lots(), this.desk.lotId())?.name ?? '');

  private readonly ofLot = computed(() => this.parking.subscribers().filter((s) => s.lotId === this.desk.lotId()));

  protected readonly pending = computed(() => pendingSubscribers(this.ofLot()));
  protected readonly activeCount = computed(() => this.ofLot().filter((s) => s.active).length);
  protected readonly monthlyTotal = computed(() =>
    this.ofLot()
      .filter((s) => s.active)
      .reduce((sum, s) => sum + s.price, 0)
  );

  protected readonly filtered = computed(() => {
    const q = this.term().trim().toLowerCase();
    const plate = normalizePlate(this.term());
    const planFilter = this.planFilter();
    const statusFilter = this.statusFilter();
    return this.ofLot().filter((sub) => {
      const matchesTerm =
        !q ||
        sub.name.toLowerCase().includes(q) ||
        sub.document.includes(q) ||
        (plate.length > 0 && normalizePlate(sub.plate).includes(plate));
      const matchesPlan = planFilter === 'todos' || sub.plan === planFilter;
      const matchesStatus = statusFilter === 'todos' || subscriberStatus(sub) === statusFilter;
      return matchesTerm && matchesPlan && matchesStatus;
    });
  });

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / PER_PAGE)));
  protected readonly currentPage = computed(() => Math.min(this.page(), this.totalPages()));

  protected readonly rows = computed(() => {
    const lang = this.lang();
    const spots = this.parking.spots();
    const start = (this.currentPage() - 1) * PER_PAGE;
    return this.filtered()
      .slice(start, start + PER_PAGE)
      .map((sub) => ({
        sub,
        status: subscriberStatus(sub),
        spotCode: sub.spotId ? (spots.find((s) => s.id === sub.spotId)?.code ?? '') : '',
        since: formatDate(sub.since, lang),
      }));
  });

  protected readonly availableSpots = computed(() => {
    const formId = this.form()?.id ?? null;
    const tickets = this.parking.tickets();
    return spotsOfLot(this.parking.spots(), this.desk.lotId()).filter(
      (s) => effectiveState(s, tickets) === 'livre' || s.subscriberId === formId
    );
  });

  protected onTerm(value: string) {
    this.term.set(value);
    this.page.set(1);
  }

  protected onPlan(value: string) {
    this.planFilter.set(value);
    this.page.set(1);
  }

  protected onStatus(value: string) {
    this.statusFilter.set(value);
    this.page.set(1);
  }

  protected clearFilters() {
    this.term.set('');
    this.planFilter.set('todos');
    this.statusFilter.set('todos');
  }

  protected openCreate() {
    this.form.set({ ...EMPTY_FORM });
    this.formError.set('');
  }

  protected openEdit(sub: Subscriber) {
    this.form.set({
      id: sub.id,
      name: sub.name,
      document: sub.document,
      phone: sub.phone,
      plate: sub.plate,
      type: sub.type,
      plan: sub.plan,
      spotId: sub.spotId,
      price: sub.price,
      dueDay: sub.dueDay,
      active: sub.active,
    });
    this.formError.set('');
  }

  protected patchForm(patch: Partial<FormState>) {
    this.form.update((current) => (current ? { ...current, ...patch } : current));
  }

  protected onPlanChange(plan: SubscriberPlan) {
    this.form.update((current) =>
      current ? { ...current, plan, spotId: plan === 'vaga-fixa' ? current.spotId : null } : current
    );
  }

  protected saveForm() {
    const form = this.form();
    if (!form) return;
    if (form.name.trim().length < 3) {
      this.formError.set(this.transloco.translate(this.pl('validation.min', 3), { count: 3 }));
      return;
    }
    if (!isValidPlate(form.plate)) {
      this.formError.set(this.transloco.translate('yard.errors.invalidPlate'));
      return;
    }
    const plate = normalizePlate(form.plate);
    if (form.id === null) {
      const { id: _id, ...rest } = form;
      this.parking.addSubscriber({ ...rest, lotId: this.desk.lotId(), plate });
      this.ui.notifySuccess(this.transloco.translate('subscribers.created', { name: form.name }));
    } else {
      const { id: _id, ...patch } = form;
      this.parking.updateSubscriber(form.id, { ...patch, plate });
      this.ui.notifySuccess(this.transloco.translate('subscribers.updated', { name: form.name }));
    }
    this.form.set(null);
  }

  protected openCharge(sub: Subscriber) {
    this.charging.set(sub);
    this.chargeMethod.set('pix');
  }

  protected confirmCharge() {
    const sub = this.charging();
    if (!sub) return;
    const ok = this.parking.chargeSubscriber(sub.id, this.chargeMethod());
    if (!ok) {
      this.ui.notifyError(this.transloco.translate('subscribers.chargeError'));
    } else {
      this.ui.notifySuccess(
        this.transloco.translate('subscribers.charged', { name: sub.name, value: this.money(sub.price) })
      );
    }
    this.charging.set(null);
  }

  protected confirmRemove() {
    const sub = this.removing();
    if (sub) {
      this.parking.removeSubscriber(sub.id);
      this.ui.notifySuccess(this.transloco.translate('subscribers.removed', { name: sub.name }));
    }
    this.removing.set(null);
  }
}
