import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { ModalComponent } from '@app/components/ui/modal.component';
import { TabsComponent, TabItem } from '@app/components/ui/tabs.component';
import { SwitchToggleComponent } from '@app/components/ui/switch-toggle.component';
import { OccupancyBarComponent } from '@app/components/pk/occupancy-bar.component';
import { AuthService } from '@app/core/services/auth.service';
import { UiService } from '@app/core/services/ui.service';
import { ParkingService } from '@app/core/services/parking.service';
import { DeskService } from '@app/core/services/desk.service';
import { LANGUAGES } from '@app/core/transloco-loader';
import { countByType, lotById, occupancyOfLot, occupancyOfSector, spotsOfLot } from '@app/core/data/query';
import { SPOT_STATE_STYLE, VEHICLE_ICON, VEHICLE_TYPES, floorKey } from '@app/lib/parking';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { usePageTitle } from '@app/core/page-title';
import type { SpotState, VehicleType } from '@app/core/data/types';

const INPUT = 'focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body';
const SECTOR_STATES: SpotState[] = ['livre', 'ocupada', 'mensalista', 'reservada', 'bloqueada'];

@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    IconComponent,
    ModalComponent,
    TabsComponent,
    SwitchToggleComponent,
    OccupancyBarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('settings.title')" [subtitle]="t('settings.subtitle')" [hasAction]="false" />

      <app-tabs [tabs]="tabs(t)" [value]="tab()" (onChange)="tab.set($event)">
        @switch (tab()) {
          <!-- ---------------- Perfil ---------------- -->
          @case (0) {
            <div class="grid gap-6 lg:grid-cols-2">
              <div class="surface-card min-w-0 rounded-2xl border p-5">
                <h3 class="mb-4 text-base font-semibold text-heading">{{ t('settings.profileTitle') }}</h3>
                <div class="space-y-4">
                  <label class="block">
                    <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('contact.name') }}</span>
                    <input [ngModel]="name()" (ngModelChange)="name.set($event)" [class]="input" />
                  </label>
                  <label class="block">
                    <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('contact.email') }}</span>
                    <input type="email" [ngModel]="email()" (ngModelChange)="email.set($event)" [class]="input" />
                  </label>
                  <label class="block">
                    <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('settings.role') }}</span>
                    <input [ngModel]="role()" (ngModelChange)="role.set($event)" [class]="input" />
                  </label>
                  <button
                    type="button"
                    (click)="saveProfile()"
                    class="flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-500 px-6 text-sm font-medium text-white transition hover:bg-brand-600"
                  >
                    <app-icon name="check" [size]="18" />
                    {{ t('common.save') }}
                  </button>
                </div>
              </div>

              <div class="surface-card min-w-0 rounded-2xl border p-5">
                <h3 class="mb-4 text-base font-semibold text-heading">{{ t('settings.prefsTitle') }}</h3>
                <ul class="divide-y divide-themed">
                  <li class="flex items-center justify-between gap-3 py-3">
                    <div class="min-w-0">
                      <p class="text-sm font-medium text-heading">{{ t('settings.alerts') }}</p>
                      <p class="text-xs text-muted">{{ t('settings.alertsHint') }}</p>
                    </div>
                    <app-switch-toggle [checked]="alerts()" (changed)="alerts.set($event)" />
                  </li>
                  <li class="flex items-center justify-between gap-3 py-3">
                    <div class="min-w-0">
                      <p class="text-sm font-medium text-heading">{{ t('settings.autoPrint') }}</p>
                      <p class="text-xs text-muted">{{ t('settings.autoPrintHint') }}</p>
                    </div>
                    <app-switch-toggle [checked]="autoPrint()" (changed)="autoPrint.set($event)" />
                  </li>
                </ul>
              </div>
            </div>
          }

          <!-- ---------------- Unidade ---------------- -->
          @case (1) {
            <div class="grid gap-6 lg:grid-cols-2">
              <div class="surface-card min-w-0 rounded-2xl border p-5">
                <h3 class="mb-4 text-base font-semibold text-heading">{{ t('settings.lotTitle') }}</h3>
                <label class="block">
                  <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('appNav.lot') }}</span>
                  <select [ngModel]="desk.lotId()" (ngModelChange)="desk.setLot(+$event)" [class]="input">
                    @for (l of parking.lots(); track l.id) {
                      <option [value]="l.id">{{ l.name }}</option>
                    }
                  </select>
                </label>
                @if (lot(); as l) {
                  <dl class="mt-5 space-y-3 text-sm">
                    <div class="flex justify-between gap-3">
                      <dt class="text-muted">{{ t('settings.address') }}</dt>
                      <dd class="min-w-0 truncate text-right text-heading">{{ l.address }}</dd>
                    </div>
                    <div class="flex justify-between gap-3">
                      <dt class="text-muted">{{ t('settings.city') }}</dt>
                      <dd class="text-heading">{{ l.city }}</dd>
                    </div>
                    <div class="flex justify-between gap-3">
                      <dt class="text-muted">{{ t('settings.hours') }}</dt>
                      <dd class="text-heading">{{ l.openTime }} — {{ l.closeTime }}</dd>
                    </div>
                    <div class="flex justify-between gap-3">
                      <dt class="text-muted">{{ t('contact.phone') }}</dt>
                      <dd class="text-heading">{{ l.phone }}</dd>
                    </div>
                  </dl>
                }
                <div class="mt-5 border-t border-themed pt-4">
                  <p class="mb-2 text-xs font-medium text-muted uppercase">{{ t('lots.occupancyNow') }}</p>
                  <app-occupancy-bar [occupancy]="occupancy()" />
                </div>
              </div>

              <div class="surface-card min-w-0 rounded-2xl border p-5">
                <h3 class="mb-4 text-base font-semibold text-heading">{{ t('settings.capacityTitle') }}</h3>
                <ul class="space-y-3">
                  @for (row of capacityRows(); track row.type) {
                    <li class="flex items-center gap-3">
                      <span
                        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-500 dark:bg-brand-500/15"
                      >
                        <app-icon [name]="row.icon" [size]="17" />
                      </span>
                      <span class="min-w-0 flex-1 truncate text-sm text-body">{{ t('vehicle.' + row.type) }}</span>
                      <span class="shrink-0 text-sm font-semibold text-heading">{{ row.count }}</span>
                    </li>
                  }
                </ul>
                <div class="mt-5 flex items-end justify-between gap-3 border-t border-themed pt-4">
                  <span class="text-sm text-muted">{{ t('settings.totalSpots') }}</span>
                  <span class="text-title-sm font-bold text-heading">{{ lotSpots().length }}</span>
                </div>
              </div>
            </div>
          }

          <!-- ---------------- Setores ---------------- -->
          @case (2) {
            <div class="space-y-4">
              @for (sector of sectorRows(); track sector.id) {
                <div class="surface-card rounded-2xl border p-5">
                  <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div class="min-w-0">
                      <h3 class="text-base font-semibold text-heading">
                        {{ t('map.sector', { name: sector.name }) }}
                      </h3>
                      <p class="text-xs text-muted">
                        {{ t('map.floor.' + sector.floorKey, sector.floorParams) }} ·
                        {{ t(pl('map.spotsTotal', sector.spotCount), { count: sector.spotCount }) }}
                      </p>
                    </div>
                    <div class="w-full sm:w-64">
                      <app-occupancy-bar [occupancy]="sector.occupancy" size="sm" />
                    </div>
                  </div>
                  <div class="mt-4 flex flex-wrap gap-2 border-t border-themed pt-4">
                    @for (state of sector.states; track state.key) {
                      <span
                        [class]="
                          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ' + state.badge
                        "
                      >
                        <span [class]="'h-1.5 w-1.5 rounded-full ' + state.dot"></span>
                        {{ t('spotState.' + state.key) }}: {{ state.value }}
                      </span>
                    }
                  </div>
                </div>
              }
              <p class="text-xs text-muted">{{ t('settings.sectorsHint') }}</p>
            </div>
          }

          <!-- ---------------- Aparência ---------------- -->
          @case (3) {
            <div class="grid gap-6 lg:grid-cols-2">
              <div class="surface-card min-w-0 rounded-2xl border p-5">
                <h3 class="mb-4 text-base font-semibold text-heading">{{ t('settings.themeTitle') }}</h3>
                <div class="grid grid-cols-2 gap-3">
                  @for (option of themeOptions; track option.key) {
                    <button
                      type="button"
                      (click)="ui.setDarkMode(option.value)"
                      [class]="
                        'flex flex-col items-center gap-2 rounded-xl border px-4 py-5 text-sm font-medium transition ' +
                        (ui.darkMode() === option.value
                          ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400'
                          : 'border-themed text-muted hover:border-brand-300')
                      "
                    >
                      <app-icon [name]="option.icon" [size]="22" />
                      {{ t('settings.themes.' + option.key) }}
                    </button>
                  }
                </div>
              </div>

              <div class="surface-card min-w-0 rounded-2xl border p-5">
                <h3 class="mb-4 text-base font-semibold text-heading">{{ t('settings.languageTitle') }}</h3>
                <div class="space-y-2">
                  @for (language of languages; track language.code) {
                    <button
                      type="button"
                      (click)="setLang(language.code)"
                      [class]="
                        'flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition ' +
                        (lang() === language.code
                          ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400'
                          : 'border-themed text-body hover:border-brand-300')
                      "
                    >
                      <span aria-hidden="true">{{ language.flag }}</span>
                      <span class="min-w-0 flex-1 truncate text-left">{{ language.label }}</span>
                      @if (lang() === language.code) {
                        <app-icon name="check" [size]="16" />
                      }
                    </button>
                  }
                </div>
              </div>

              <div class="surface-card min-w-0 rounded-2xl border p-5 lg:col-span-2">
                <h3 class="mb-1 text-base font-semibold text-heading">{{ t('settings.dataTitle') }}</h3>
                <p class="mb-4 text-sm text-muted">{{ t('settings.dataDesc') }}</p>
                <div class="flex flex-wrap gap-3">
                  <button
                    type="button"
                    (click)="ui.openCookieBanner()"
                    class="flex h-11 items-center gap-2 rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:text-heading"
                  >
                    <app-icon name="cookie" [size]="16" />
                    {{ t('settings.cookiePrefs') }}
                  </button>
                  <button
                    type="button"
                    (click)="confirmReset.set(true)"
                    class="flex h-11 items-center gap-2 rounded-lg border border-themed px-4 text-sm font-medium text-error-600 transition hover:border-error-500"
                  >
                    <app-icon name="refresh-cw" [size]="16" />
                    {{ t('settings.reset') }}
                  </button>
                </div>
              </div>
            </div>
          }
        }
      </app-tabs>

      <app-modal
        [open]="confirmReset()"
        (closed)="confirmReset.set(false)"
        [title]="t('settings.resetTitle')"
        [subtitle]="t('settings.resetSubtitle')"
        size="sm"
        [hasFooter]="true"
      >
        <p class="text-sm text-body">{{ t('settings.resetConfirm') }}</p>

        <ng-container modalFooter>
          <button
            type="button"
            (click)="confirmReset.set(false)"
            class="rounded-lg border border-themed px-4 py-2 text-sm font-medium text-body transition hover:text-heading"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            (click)="reset()"
            class="rounded-lg bg-error-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-error-600"
          >
            {{ t('settings.reset') }}
          </button>
        </ng-container>
      </app-modal>
    </div>
  `,
})
export class SettingsPageComponent {
  protected ui = inject(UiService);
  protected parking = inject(ParkingService);
  protected desk = inject(DeskService);
  private auth = inject(AuthService);
  private transloco = inject(TranslocoService);
  protected lang = activeLang();

  protected pl = usePlural();
  protected readonly input = INPUT;
  protected readonly languages = LANGUAGES;
  protected readonly themeOptions = [
    { value: false, icon: 'sun', key: 'light' },
    { value: true, icon: 'moon', key: 'dark' },
  ];

  protected readonly tab = signal(0);
  protected readonly name = signal(this.auth.user()?.name ?? '');
  protected readonly email = signal(this.auth.user()?.email ?? '');
  protected readonly role = signal(this.auth.user()?.role ?? '');
  protected readonly alerts = signal(true);
  protected readonly autoPrint = signal(false);
  protected readonly confirmReset = signal(false);

  constructor() {
    usePageTitle('settings.title');
  }

  protected tabs(t: (key: string) => string): TabItem[] {
    return [
      { label: t('settings.tabProfile'), icon: 'user' },
      { label: t('settings.tabLot'), icon: 'map-pin' },
      { label: t('settings.tabSectors'), icon: 'grid' },
      { label: t('settings.tabAppearance'), icon: 'palette' },
    ];
  }

  protected readonly lot = computed(() => lotById(this.parking.lots(), this.desk.lotId()));
  protected readonly lotSpots = computed(() => spotsOfLot(this.parking.spots(), this.desk.lotId()));
  protected readonly occupancy = computed(() =>
    occupancyOfLot(this.parking.spots(), this.parking.tickets(), this.desk.lotId())
  );

  protected readonly capacityRows = computed(() => {
    const byType = countByType(this.parking.spots(), this.desk.lotId());
    return VEHICLE_TYPES.filter((vt: VehicleType) => byType[vt] > 0).map((vt) => ({
      type: vt,
      icon: VEHICLE_ICON[vt],
      count: byType[vt],
    }));
  });

  protected readonly sectorRows = computed(() => {
    const spots = this.parking.spots();
    const tickets = this.parking.tickets();
    return (this.lot()?.sectors ?? []).map((sector) => {
      const occupancy = occupancyOfSector(spots, tickets, sector.id);
      const fk = floorKey(sector.floor);
      return {
        id: sector.id,
        name: sector.name,
        spotCount: sector.spotCount,
        occupancy,
        floorKey: fk.key,
        floorParams: fk.params,
        states: SECTOR_STATES.map((state) => {
          const manual = spots.filter((s) => s.sectorId === sector.id && s.state === state).length;
          const value = state === 'ocupada' ? occupancy.occupied : state === 'livre' ? occupancy.free : manual;
          return {
            key: state,
            value,
            badge: SPOT_STATE_STYLE[state].badge,
            dot: SPOT_STATE_STYLE[state].dot,
          };
        }),
      };
    });
  });

  protected saveProfile() {
    this.auth.updateProfile({ name: this.name(), email: this.email(), role: this.role() });
    this.ui.notifySuccess(this.transloco.translate('settings.profileSaved'));
  }

  protected setLang(code: string) {
    this.transloco.setActiveLang(code);
    try {
      localStorage.setItem('lang', code);
    } catch {}
  }

  protected reset() {
    this.parking.resetDemo();
    this.confirmReset.set(false);
    this.ui.notifySuccess(this.transloco.translate('settings.resetDone'));
  }
}
