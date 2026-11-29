<script lang="ts">
  import { ANIME_SHEET_DETAIL_RE, isAnimeSheetDevice } from '#lib/anime-sheet'
  import { animeSheet, markAnimeSheetClosed, openAnimeSheet } from '#lib/anime-sheet.svelte'
  import { beforeNavigate, goto } from '$app/navigation'
  let { children } = $props()

  beforeNavigate(navigation => {
    if (navigation.shallow || !navigation.to) return
    if (navigation.type === 'popstate' || navigation.type === 'leave') return
    if (!navigation.to.route?.id) return

    if (animeSheet.open) {
      markAnimeSheetClosed()
      navigation.cancel()
      void goto(navigation.to.url, { replace: true })
      return
    }

    if (!navigation.from) return
    if (!ANIME_SHEET_DETAIL_RE.test(navigation.to.url.pathname)) return
    if (!isAnimeSheetDevice()) return
    const malId = Number(navigation.to.params?.malId)
    navigation.cancel()
    openAnimeSheet(malId, navigation.to.url.href)
  })
</script>

{@render children()}
