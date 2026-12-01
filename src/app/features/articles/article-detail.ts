import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { PostContent } from '../../core/models/post.model';
import { PostsService } from '../../core/services/posts.service';
import { SeoService } from '../../core/services/seo.service';
import { LibraryService } from '../../core/services/library.service';
import { slugify } from '../../core/utilities/slugify';
import { ArticleCard } from '../../shared/components/article-card/article-card';
import { ReadingProgress } from '../../shared/components/reading-progress/reading-progress';
import { TableOfContents } from '../../shared/components/table-of-contents/table-of-contents';
import { TopicChip } from '../../shared/components/topic-chip/topic-chip';
import { Breadcrumbs } from '../../shared/components/breadcrumbs/breadcrumbs';
import { FormatDatePipe } from '../../shared/pipes/format-date.pipe';
import { Reveal } from '../../shared/directives/reveal.directive';
import { TopicMark } from '../../shared/components/topic-mark/topic-mark';
import { Flow } from '../../shared/flow-engine';

const FLOW_SKINS = ['blueprint', 'nebula', 'radar', 'dots', 'circuit', 'paper'];

@Component({
  selector: 'app-article-detail',
  imports: [
    RouterLink,
    ArticleCard,
    ReadingProgress,
    TableOfContents,
    TopicChip,
    Breadcrumbs,
    FormatDatePipe,
    Reveal,
    TopicMark,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-reading-progress [minutes]="post()?.readingTimeMinutes ?? 0" />

    @if (resume(); as resumeAt) {
      <div class="animate-pop fixed inset-x-4 bottom-5 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-edge bg-surface/95 p-3 pl-4 shadow-2xl shadow-black/20 backdrop-blur-xl" role="status">
        <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent" aria-hidden="true">
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" />
          </svg>
        </span>
        <p class="min-w-0 flex-1 text-sm text-ink-soft">
          You were <span class="font-semibold text-ink">{{ resumeAt }}%</span> through this one.
        </p>
        <button
          type="button"
          (click)="resumeReading(resumeAt)"
          class="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong"
        >
          Resume
        </button>
        <button
          type="button"
          (click)="resume.set(null)"
          class="grid size-7 shrink-0 place-items-center rounded-lg text-ink-faint transition-colors hover:bg-raised hover:text-ink"
          aria-label="Dismiss"
        >
          <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    }

    @if (post(); as post) {
      <div class="animate-page">
        <section class="cr-band">
          <div class="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
            <div class="max-w-3xl">
              <app-breadcrumbs [crumbs]="crumbs()" />

              <a
                [routerLink]="['/topics', post.categorySlug]"
                class="mt-5 inline-flex items-center gap-2 rounded-lg border border-edge bg-surface/70 py-1 pl-1 pr-3 text-[11px] font-bold uppercase tracking-wider text-accent backdrop-blur-sm transition-colors hover:border-accent/50 hover:text-accent-strong"
              >
                <app-topic-mark [slug]="post.categorySlug" [name]="post.category" size="sm" />
                {{ post.category }}
              </a>

              <h1 class="cr-title mt-4 font-extrabold text-ink">
                {{ post.title }}
              </h1>

              <p class="mt-4 text-[15px] leading-relaxed text-ink-soft sm:text-lg">
                {{ post.description }}
              </p>

              <div class="mt-6 flex flex-wrap items-center gap-x-2.5 gap-y-3 border-t border-edge/70 pt-4 text-sm text-ink-faint">
                <time [attr.datetime]="post.publishedAt">{{ post.publishedAt | formatDate }}</time>
                @if (post.updatedAt && post.updatedAt !== post.publishedAt) {
                  <span aria-hidden="true" class="size-0.5 rounded-full bg-current"></span>
                  <span>Updated {{ post.updatedAt | formatDate }}</span>
                }
                <span aria-hidden="true" class="size-0.5 rounded-full bg-current"></span>
                <span>{{ post.readingTimeMinutes }} min read</span>

                <span class="flex w-full items-center gap-1.5 sm:ml-auto sm:w-auto">
                  <button
                    type="button"
                    (click)="library.toggleSaved(post.slug)"
                    class="flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors"
                    [class]="saved() ? 'border-accent bg-accent-soft text-accent' : 'border-edge bg-surface/60 text-ink-soft hover:border-accent hover:text-accent'"
                    [attr.aria-pressed]="saved()"
                  >
                    <svg class="size-3.5" viewBox="0 0 24 24" [attr.fill]="saved() ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
                      <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" />
                    </svg>
                    {{ saved() ? 'Saved' : 'Save' }}
                  </button>
                  <button
                    type="button"
                    (click)="copyLink()"
                    class="flex h-8 items-center gap-1.5 rounded-lg border border-edge bg-surface/60 px-2.5 text-xs font-medium text-ink-soft transition-colors hover:border-accent hover:text-accent"
                    [attr.aria-label]="linkCopied() ? 'Link copied' : 'Copy link to this article'"
                  >
                    @if (linkCopied()) {
                      <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                      Copied
                    } @else {
                      <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
                        <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
                      </svg>
                      Copy link
                    }
                  </button>
                  <button
                    type="button"
                    (click)="shareOn('x')"
                    class="grid size-8 place-items-center rounded-lg border border-edge bg-surface/60 text-ink-soft transition-colors hover:border-accent hover:text-accent"
                    aria-label="Share on X"
                  >
                    <svg class="size-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.4l-5.8-7.58-6.64 7.58H.47l8.6-9.83L0 1.15h7.59l5.24 6.93ZM17.6 20.64h2.04L6.49 3.24H4.3Z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    (click)="shareOn('linkedin')"
                    class="grid size-8 place-items-center rounded-lg border border-edge bg-surface/60 text-ink-soft transition-colors hover:border-accent hover:text-accent"
                    aria-label="Share on LinkedIn"
                  >
                    <svg class="size-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05a3.74 3.74 0 0 1 3.37-1.85c3.6 0 4.27 2.37 4.27 5.46ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56ZM22.22 0H1.77C.79 0 0 .77 0 1.72v20.55C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.72C24 .77 23.2 0 22.22 0Z" />
                    </svg>
                  </button>
                </span>
              </div>
            </div>
          </div>
        </section>

        <div class="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
          <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_230px] lg:gap-12">
            <div class="w-full max-w-3xl">
              <div class="article-body" [innerHTML]="safeHtml()" (click)="onBodyClick($event)"></div>

              @if (content().sources.length > 0) {
                <section class="mt-12 rounded-2xl border border-edge bg-surface/70 p-6 backdrop-blur-sm" aria-labelledby="sources-heading">
                  <h2 id="sources-heading" class="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-faint">
                    Sources &amp; further reading
                  </h2>
                  <ul class="mt-4 space-y-3">
                    @for (source of content().sources; track source.title) {
                      <li class="text-sm leading-relaxed">
                        @if (source.url) {
                          <a
                            [href]="source.url"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="font-medium text-accent underline decoration-1 underline-offset-2 hover:text-accent-strong"
                          >
                            {{ source.title }}
                          </a>
                        } @else {
                          <span class="font-medium text-ink">{{ source.title }}</span>
                        }
                        @if (source.author) {
                          <span class="text-ink-soft"> — {{ source.author }}</span>
                        }
                        @if (source.publisher) {
                          <span class="text-ink-faint"> · {{ source.publisher }}</span>
                        }
                      </li>
                    }
                  </ul>
                  <p class="mt-4 text-xs leading-relaxed text-ink-faint">
                    This article summarises publicly documented engineering work. Credit for the
                    original research and writing belongs to the authors and teams listed above.
                  </p>
                </section>
              }

              <footer class="mt-12">
                <p class="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-faint">
                  Tagged
                </p>
                <div class="mt-3 flex flex-wrap gap-2">
                  @for (tag of tagChips(); track tag.slug) {
                    <app-topic-chip [name]="tag.name" [slug]="tag.slug" />
                  }
                </div>
              </footer>

              @if (related().length > 0) {
                <section appReveal class="mt-14 border-t border-edge pt-10" aria-label="Related articles">
                  <h2 class="text-xl font-bold tracking-tight text-ink">Keep reading</h2>
                  <div class="mt-6 grid gap-5 sm:grid-cols-2">
                    @for (relatedPost of related(); track relatedPost.slug) {
                      <app-article-card [post]="relatedPost" />
                    }
                  </div>
                </section>
              }
            </div>

            <aside class="hidden lg:block" aria-label="Article navigation">
              @if (content().headings.length > 1) {
                <div class="sticky top-24">
                  <app-table-of-contents [headings]="content().headings" />
                </div>
              }
            </aside>
          </div>
        </div>
      </div>
    }
  `,
})
export class ArticleDetail {
  /** Route param, bound by the router. */
  readonly slug = input.required<string>();
  /** Resolved article body, bound by the router from articleContentResolver. */
  readonly content = input.required<PostContent>();

  private readonly postsService = inject(PostsService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly seo = inject(SeoService);
  private readonly document = inject(DOCUMENT);
  protected readonly library = inject(LibraryService);

  protected readonly linkCopied = signal(false);
  protected readonly saved = computed(() => this.library.isSaved(this.slug()));

  /** The unfinished position to offer resuming from, once per article opened. */
  protected readonly resume = linkedSignal<number | null>(() => {
    const slug = this.slug();
    if (!this.library.ready()) return null;
    const progress = untracked(() => this.library.entry(slug)?.progress ?? 0);
    return progress >= 5 && progress < 90 ? progress : null;
  });

  protected readonly post = computed(() => this.postsService.bySlug(this.slug()));
  protected readonly related = computed(() => {
    const post = this.post();
    return post ? this.postsService.related(post) : [];
  });
  protected readonly tagChips = computed(() => {
    const post = this.post();
    if (!post) return [];
    /* A tag spelled like a category resolves to that category's page. */
    return [...new Set(post.tags.map(slugify))]
      .map((slug) => this.postsService.topicBySlug(slug))
      .filter((tag): tag is NonNullable<typeof tag> => tag !== undefined);
  });

  protected readonly crumbs = computed(() => {
    const post = this.post();
    return [
      { label: 'Articles', link: '/articles' },
      { label: post?.category ?? '', link: ['/topics', post?.categorySlug ?? ''] },
      { label: post?.title ?? '' },
    ];
  });

  /* The HTML is authored in this repository and rendered at build time,
     so bypassing sanitization here does not expose reader-supplied input. */
  protected readonly safeHtml = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.content().html),
  );

  constructor() {
    effect(() => {
      const post = this.post();
      if (post) {
        this.seo.article(post);
      }
    });

    /* Count the visit once the library has loaded (browser only). */
    effect(() => {
      const slug = this.slug();
      if (this.library.ready()) {
        untracked(() => this.library.record(slug, 0));
      }
    });

    /* Each ```flow block arrives as a prerendered list of steps; in the
       browser it is swapped for the moving walkthrough player. */
    const host = inject(ElementRef<HTMLElement>);
    afterRenderEffect(() => {
      this.safeHtml();
      host.nativeElement.querySelectorAll('.cr-flow:not([data-mounted])').forEach((el: HTMLElement, i: number) => {
        el.dataset['mounted'] = '1';
        try {
          el.replaceChildren(Flow.mount(Flow.parse(JSON.parse(el.dataset['flow'] ?? '')), { skin: FLOW_SKINS[i % FLOW_SKINS.length] }));
        } catch (e) {
          console.error('walkthrough', e);
        }
      });
    });

    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const save = () => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (max > 0 && this.library.ready()) {
          const progress = Math.min(100, (window.scrollY / max) * 100);
          this.library.record(this.slug(), progress);
          /* Reading on unprompted: the resume offer has served its purpose. */
          if (progress > 10) this.resume.set(null);
        }
      };
      /* Debounced, so the router's smooth scroll-to-top on navigation is
         judged by where it settles, not the positions it passes through. */
      const onScroll = () => {
        clearTimeout(timer);
        timer = setTimeout(save, 400);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      destroyRef.onDestroy(() => {
        clearTimeout(timer);
        window.removeEventListener('scroll', onScroll);
      });
    });
  }

  protected resumeReading(progress: number): void {
    const max = this.document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: (max * progress) / 100, behavior: 'smooth' });
    this.resume.set(null);
  }

  protected copyLink(): void {
    const url = this.document.location.href;
    void navigator.clipboard.writeText(url).then(() => {
      this.linkCopied.set(true);
      setTimeout(() => this.linkCopied.set(false), 2000);
    });
  }

  protected shareOn(network: 'x' | 'linkedin'): void {
    const url = encodeURIComponent(this.document.location.href);
    const title = encodeURIComponent(this.post()?.title ?? '');
    const shareUrl =
      network === 'x'
        ? `https://twitter.com/intent/tweet?url=${url}&text=${title}`
        : `https://www.linkedin.com/sharing/share-offsite/?url=${url}`;
    window.open(shareUrl, '_blank', 'noopener,noreferrer,width=600,height=500');
  }

  protected onBodyClick(event: Event): void {
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLButtonElement>('.cr-copy');
    if (!button) {
      return;
    }
    const code = button.closest('.cr-code')?.querySelector('code')?.textContent ?? '';
    void navigator.clipboard.writeText(code).then(() => {
      button.textContent = 'Copied!';
      setTimeout(() => {
        button.textContent = 'Copy';
      }, 1500);
    });
  }
}
