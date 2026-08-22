import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { LotCardComponent } from '@app/components/pk/lot-card.component';
import { ParkingService } from '@app/core/services/parking.service';
import { HOW_STEPS, MONTHLY_PLANS, TESTIMONIALS, avatarUrl, pkImage } from '@app/core/data/mock';
import { occupancyOf, occupancyOfLot } from '@app/core/data/query';
import { formatCurrency } from '@app/lib/format';
import { VEHICLE_ICON } from '@app/lib/parking';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { usePageTitle } from '@app/core/page-title';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [RouterLink, FormsModule, TranslocoModule, IconComponent, EmptyStateComponent, LotCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <!-- ---------------- Hero ---------------- -->
      <section class="relative isolate overflow-hidden">
        <div class="absolute inset-0 -z-10">
          <img [src]="heroImage" alt="" class="h-full w-full object-cover" />
          <div class="absolute inset-0 bg-gradient-to-r from-gray-900/95 via-gray-900/80 to-gray-900/40"></div>
        </div>

        <div class="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div class="max-w-2xl">
            <span
              class="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white ring-1 ring-white/25 backdrop-blur"
            >
              <span class="h-2 w-2 rounded-full bg-success-400"></span>
              {{ t(pl('home.heroBadge', network().free), { count: network().free }) }}
            </span>
            <h1 class="mt-5 text-title-md font-bold text-white sm:text-title-lg">{{ t('home.heroTitle') }}</h1>
            <p class="mt-4 max-w-xl text-base text-gray-200 sm:text-lg">{{ t('home.heroSubtitle') }}</p>

            <form class="mt-8 flex flex-col gap-3 sm:flex-row" (ngSubmit)="search()">
              <div class="relative min-w-0 flex-1">
                <span class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-gray-400">
                  <app-icon name="map-pin" [size]="18" />
                </span>
                <input
                  name="term"
                  [ngModel]="term()"
                  (ngModelChange)="term.set($event)"
                  [placeholder]="t('home.searchPlaceholder')"
                  [attr.aria-label]="t('home.searchPlaceholder')"
                  class="focus-ring h-12 w-full rounded-xl border border-white/20 bg-white/95 pr-4 pl-11 text-sm text-gray-900 placeholder:text-gray-500 dark:bg-gray-900/90 dark:text-gray-100"
                />
              </div>
              <button
                type="submit"
                class="flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-500 px-6 text-sm font-semibold text-white transition hover:bg-brand-600"
              >
                <app-icon name="search" [size]="18" />
                {{ t('home.searchCta') }}
              </button>
            </form>

            <dl class="mt-10 grid max-w-lg grid-cols-3 gap-4">
              @for (item of heroStats(); track item.k) {
                <div class="min-w-0 rounded-xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur">
                  <dt class="truncate text-xs text-gray-300">{{ t('home.stats.' + item.k) }}</dt>
                  <dd class="mt-1 text-2xl font-bold text-white">{{ item.v }}</dd>
                </div>
              }
            </dl>
          </div>
        </div>
      </section>

      <!-- ---------------- Unidades ---------------- -->
      <section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div class="min-w-0">
            <h2 class="text-title-sm font-bold text-heading">{{ t('home.lotsTitle') }}</h2>
            <p class="mt-1 text-sm text-muted">{{ t('home.lotsSubtitle') }}</p>
          </div>
          <a
            routerLink="/unidades"
            class="inline-flex shrink-0 items-center gap-2 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            {{ t('home.allLots') }}
            <app-icon name="arrow-right" [size]="16" />
          </a>
        </div>

        @if (matched().length === 0) {
          <app-empty-state
            icon="map-pin"
            [title]="t('lots.emptyTitle')"
            [description]="t('lots.emptyDesc')"
            [hasAction]="true"
          >
            <button
              type="button"
              (click)="term.set('')"
              class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
            >
              {{ t('common.clearFilters') }}
            </button>
          </app-empty-state>
        } @else {
          <div class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            @for (lot of matched(); track lot.id) {
              <app-lot-card [lot]="lot" [spots]="parking.spots()" [tickets]="parking.tickets()" />
            }
          </div>
        }
      </section>

      <!-- ---------------- Planos ---------------- -->
      <section class="border-y border-themed bg-gray-50 py-16 dark:bg-gray-900/40">
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="mx-auto max-w-2xl text-center">
            <h2 class="text-title-sm font-bold text-heading">{{ t('home.plansTitle') }}</h2>
            <p class="mt-2 text-sm text-muted">{{ t('home.plansSubtitle') }}</p>
          </div>

          <div class="mt-10 grid gap-6 md:grid-cols-3">
            @for (plan of plans; track plan.id) {
              <div
                [class]="
                  'surface-card relative flex flex-col rounded-2xl border p-6 ' +
                  (plan.popular ? 'border-brand-500 shadow-theme-lg' : 'shadow-theme-sm')
                "
              >
                @if (plan.popular) {
                  <span
                    class="absolute -top-3 left-6 rounded-full bg-brand-500 px-3 py-1 text-[11px] font-semibold text-white"
                  >
                    {{ t('plans.popular') }}
                  </span>
                }
                <span
                  class="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-500 dark:bg-brand-500/15"
                >
                  <app-icon [name]="plan.icon" [size]="22" />
                </span>
                <h3 class="mt-4 text-lg font-semibold text-heading">{{ t('plans.items.' + plan.id + '.name') }}</h3>
                <p class="mt-1 text-sm text-muted">{{ t('plans.items.' + plan.id + '.desc') }}</p>
                <p class="mt-4 text-title-sm font-bold text-heading">
                  {{ money(plan.price) }}
                  <span class="ml-1 text-sm font-normal text-muted">{{ t('plans.perMonth') }}</span>
                </p>
                <ul class="mt-5 flex-1 space-y-2.5">
                  @for (n of featureRange(plan.features); track n) {
                    <li class="flex items-start gap-2 text-sm text-body">
                      <app-icon name="check-circle" [size]="16" class="mt-0.5 shrink-0 text-success-500" />
                      <span class="min-w-0">{{ t('plans.items.' + plan.id + '.f' + n) }}</span>
                    </li>
                  }
                </ul>
                <a
                  routerLink="/planos"
                  [class]="
                    'mt-6 flex h-11 items-center justify-center rounded-lg text-sm font-medium transition ' +
                    (plan.popular
                      ? 'bg-brand-500 text-white hover:bg-brand-600'
                      : 'border border-themed text-body hover:border-brand-500 hover:text-brand-600')
                  "
                >
                  {{ t('plans.subscribe') }}
                </a>
              </div>
            }
          </div>
        </div>
      </section>

      <!-- ---------------- Como funciona ---------------- -->
      <section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div class="mx-auto max-w-2xl text-center">
          <h2 class="text-title-sm font-bold text-heading">{{ t('home.howTitle') }}</h2>
          <p class="mt-2 text-sm text-muted">{{ t('home.howSubtitle') }}</p>
        </div>
        <ol class="mt-10 grid gap-6 md:grid-cols-3">
          @for (step of steps; track step; let i = $index) {
            <li class="surface-card rounded-2xl border p-6">
              <span
                class="flex h-10 w-10 items-center justify-center rounded-full bg-brand-500 text-sm font-bold text-white"
              >
                {{ i + 1 }}
              </span>
              <h3 class="mt-4 text-base font-semibold text-heading">{{ t('home.steps.' + step + '.title') }}</h3>
              <p class="mt-1.5 text-sm text-muted">{{ t('home.steps.' + step + '.desc') }}</p>
            </li>
          }
        </ol>
      </section>

      <!-- ---------------- Depoimentos ---------------- -->
      <section class="border-t border-themed bg-gray-50 py-16 dark:bg-gray-900/40">
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 class="text-center text-title-sm font-bold text-heading">{{ t('home.testimonialsTitle') }}</h2>
          <div class="mt-10 grid gap-6 md:grid-cols-3">
            @for (item of testimonials(); track item.id) {
              <figure class="surface-card flex flex-col rounded-2xl border p-6 shadow-theme-sm">
                <div class="flex gap-0.5 text-warning-400">
                  @for (star of stars; track star) {
                    <app-icon name="star" [size]="15" />
                  }
                </div>
                <blockquote class="mt-4 flex-1 text-sm text-body">
                  “{{ t('home.testimonials.' + item.id + '.quote') }}”
                </blockquote>
                <figcaption class="mt-5 flex items-center gap-3 border-t border-themed pt-4">
                  <img [src]="item.avatar" alt="" loading="lazy" class="h-10 w-10 shrink-0 rounded-full object-cover" />
                  <div class="min-w-0">
                    <p class="truncate text-sm font-medium text-heading">
                      {{ t('home.testimonials.' + item.id + '.name') }}
                    </p>
                    <p class="truncate text-xs text-muted">
                      {{ item.lotName }}
                      @if (item.percent !== null) {
                        · {{ t('map.percent', { value: item.percent }) }}
                      }
                    </p>
                  </div>
                </figcaption>
              </figure>
            }
          </div>
        </div>
      </section>

      <!-- ---------------- CTA ---------------- -->
      <section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div
          class="flex flex-col items-start gap-6 rounded-2xl bg-brand-500 p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between"
        >
          <div class="min-w-0">
            <h2 class="text-title-sm font-bold">{{ t('home.ctaTitle') }}</h2>
            <p class="mt-2 max-w-xl text-sm text-brand-50">{{ t('home.ctaSubtitle') }}</p>
          </div>
          <div class="flex shrink-0 flex-wrap gap-3">
            <a
              routerLink="/planos"
              class="flex h-11 items-center gap-2 rounded-lg bg-white px-6 text-sm font-semibold text-brand-600 transition hover:bg-brand-50"
            >
              <app-icon [name]="carIcon" [size]="18" />
              {{ t('plans.subscribe') }}
            </a>
            <a
              routerLink="/contato"
              class="flex h-11 items-center rounded-lg border border-white/40 px-6 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              {{ t('nav.contact') }}
            </a>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class HomePageComponent {
  protected parking = inject(ParkingService);
  private router = inject(Router);
  private lang = activeLang();

  protected pl = usePlural();
  protected readonly term = signal('');
  protected readonly heroImage = pkImage('hero-cidade', 1600, 900);
  protected readonly plans = MONTHLY_PLANS;
  protected readonly steps = HOW_STEPS;
  protected readonly carIcon = VEHICLE_ICON.carro;
  protected readonly stars = [1, 2, 3, 4, 5];

  protected readonly network = computed(() => occupancyOf(this.parking.spots(), this.parking.tickets()));

  protected readonly matched = computed(() => {
    const q = this.term().trim().toLowerCase();
    const lots = this.parking.lots();
    if (!q) return lots;
    return lots.filter(
      (l) =>
        l.name.toLowerCase().includes(q) || l.city.toLowerCase().includes(q) || l.address.toLowerCase().includes(q)
    );
  });

  protected readonly heroStats = computed(() => [
    { k: 'lots', v: this.parking.lots().length },
    { k: 'spots', v: this.network().total },
    { k: 'free', v: this.network().free },
  ]);

  protected readonly testimonials = computed(() =>
    TESTIMONIALS.map((item) => {
      const lot = this.parking.lots().find((l) => l.slug === item.lotSlug);
      const occ = lot ? occupancyOfLot(this.parking.spots(), this.parking.tickets(), lot.id) : null;
      return {
        id: item.id,
        avatar: avatarUrl(item.seed),
        lotName: lot?.name ?? '',
        percent: occ ? occ.percent : null,
      };
    })
  );

  protected money = (value: number) => formatCurrency(value, this.lang());

  protected featureRange(count: number) {
    return Array.from({ length: count }, (_, i) => i + 1);
  }

  protected search() {
    this.router.navigate(['/unidades'], { queryParams: { q: this.term() } });
  }
}
