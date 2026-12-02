export interface RecipeSearchLinks {
  google: string;
  kwestiaSmaku: string;
  aniaGotuje: string;
}

export function buildRecipeSearchLinks(dishName: string): RecipeSearchLinks {
  const trimmed = dishName.trim();
  return {
    google: `https://www.google.com/search?q=${encodeURIComponent(`${trimmed} przepis`)}`,
    kwestiaSmaku: `https://www.google.com/search?q=${encodeURIComponent(`site:kwestiasmaku.com ${trimmed}`)}`,
    aniaGotuje: `https://www.google.com/search?q=${encodeURIComponent(`site:aniagotuje.pl ${trimmed}`)}`,
  };
}
