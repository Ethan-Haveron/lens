// Lens — Bundled technology fingerprints
// Plain data injected alongside extractor.js, so detection stays 100% local.
// No network requests, no external APIs, no CDN lookups.
//
// Rule shape:
//   name        Display name
//   category    cms | cdn | analytics | js | wp
//   html        RegExp[] tested against a DOM/URL/meta/inline-script haystack
//   selectors   CSS selectors that prove the technology when present
//   headers     { 'lowercase-header': RegExp } tested against the same-origin HEAD
//   cookies     RegExp[] tested against non-HttpOnly document.cookie names
//   version     [{ where: 'html'|'header', name?, re }] first capture group wins
//   slug        WordPress plugin folder, used to pull `?ver=` versions
//   implies     Names added automatically (e.g. Next.js implies React)

(() => {
  const categories = [
    { key: 'cms', label: 'CMS / Ecommerce' },
    { key: 'cdn', label: 'CDN & Server' },
    { key: 'analytics', label: 'Analytics & Tag Manager' },
    { key: 'js', label: 'JavaScript' },
    { key: 'wp', label: 'WordPress Ecosystem' }
  ];

  const rules = [
    // ---------------------------------------------------------------- CMS / Ecommerce
    {
      name: 'WordPress',
      category: 'cms',
      html: [/\/wp-(?:content|includes)\//i, /\/wp-json\//i],
      selectors: ['link[href*="/wp-content/"]', 'script[src*="/wp-content/"]'],
      version: [{ where: 'html', re: /generator=WordPress\s*([\d.]+)/i }]
    },
    {
      name: 'Shopify',
      category: 'cms',
      html: [/cdn\.shopify\.com/i, /shopify-section/i, /Shopify\.theme/i]
    },
    {
      name: 'Wix',
      category: 'cms',
      html: [/wixstatic\.com/i, /_wixCIDX/i, /wix\.com\/[^"'\s]*\.js/i]
    },
    {
      name: 'Squarespace',
      category: 'cms',
      html: [/static\.squarespace\.com/i, /squarespace-cdn\.com/i]
    },
    {
      name: 'Webflow',
      category: 'cms',
      html: [/data-wf-(?:page|site)/i, /webflow\.(?:com|io)/i]
    },
    {
      name: 'Drupal',
      category: 'cms',
      html: [/\/sites\/(?:default|all)\/(?:files|modules|themes)\//i, /Drupal\.settings/i]
    },
    {
      name: 'Joomla',
      category: 'cms',
      html: [/\/media\/jui\//i, /\/components\/com_/i]
    },
    {
      name: 'Magento',
      category: 'cms',
      html: [/\/static\/version\d+\//i, /mage\/cookies/i]
    },
    {
      name: 'Ghost',
      category: 'cms',
      html: [/ghost(?:\.org|\.io)\//i, /\/ghost\/(?:assets|api)\//i, /ghost-url/i]
    },

    // ---------------------------------------------------------------- CDN & Server
    {
      name: 'Cloudflare',
      category: 'cdn',
      headers: { server: /cloudflare/i, 'cf-ray': /./ },
      html: [/cdnjs\.cloudflare\.com/i, /\/cdn-cgi\//i]
    },
    {
      name: 'jsDelivr',
      category: 'cdn',
      html: [/cdn\.jsdelivr\.net/i]
    },
    {
      name: 'Fastly',
      category: 'cdn',
      headers: { 'x-served-by': /fastly/i, 'x-fastly-request-id': /./ }
    },
    {
      name: 'Vercel',
      category: 'cdn',
      headers: { 'x-vercel-id': /./, server: /vercel/i }
    },
    {
      name: 'Netlify',
      category: 'cdn',
      headers: { server: /netlify/i, 'x-nf-request-id': /./ }
    },
    {
      name: 'Amazon CloudFront',
      category: 'cdn',
      headers: { 'x-amz-cf-id': /./, via: /cloudfront/i }
    },
    {
      name: 'LiteSpeed',
      category: 'cdn',
      headers: { server: /litespeed/i, 'x-litespeed-cache': /./ }
    },
    {
      name: 'nginx',
      category: 'cdn',
      headers: { server: /nginx/i },
      version: [{ where: 'header', name: 'server', re: /nginx\/([\d.]+)/i }]
    },
    {
      name: 'Apache',
      category: 'cdn',
      headers: { server: /apache/i },
      version: [{ where: 'header', name: 'server', re: /apache\/([\d.]+)/i }]
    },
    {
      name: 'PHP',
      category: 'cdn',
      headers: { 'x-powered-by': /php/i },
      version: [{ where: 'header', name: 'x-powered-by', re: /php\/([\d.]+)/i }]
    },
    {
      name: 'Cloudinary',
      category: 'cdn',
      html: [/res\.cloudinary\.com/i]
    },
    {
      name: 'cdnjs',
      category: 'cdn',
      html: [/cdnjs\.cloudflare\.com/i]
    },

    // ---------------------------------------------------------------- Analytics & Tag Manager
    {
      name: 'Google Analytics',
      category: 'analytics',
      html: [/googletagmanager\.com\/gtag\/js/i, /google-analytics\.com\/(?:analytics|ga)\.js/i, /gtag\(/i],
      cookies: [/^_ga$/]
    },
    {
      name: 'Google Tag Manager',
      category: 'analytics',
      html: [/googletagmanager\.com\/gtm\.js/i, /dataLayer\s*=/i]
    },
    {
      name: 'Meta Pixel',
      category: 'analytics',
      html: [/connect\.facebook\.net\/[^"'\s]*fbevents/i, /fbq\(/i]
    },
    {
      name: 'Hotjar',
      category: 'analytics',
      html: [/static\.hotjar\.com/i, /hj\(/i]
    },
    {
      name: 'Plausible',
      category: 'analytics',
      html: [/plausible\.io\/js/i]
    },
    {
      name: 'Segment',
      category: 'analytics',
      html: [/cdn\.segment\.(?:com|io)\//i]
    },
    {
      name: 'Matomo',
      category: 'analytics',
      html: [/matomo\.js/i, /piwik\.js/i]
    },
    {
      name: 'Microsoft Clarity',
      category: 'analytics',
      html: [/clarity\.ms/i]
    },

    // ---------------------------------------------------------------- JavaScript
    {
      name: 'React',
      category: 'js',
      html: [/data-reactroot/i, /__REACT_DEVTOOLS_GLOBAL_HOOK__/i, /react(?:-dom)?(?:@|\.production\.min|\.development)\.js/i]
    },
    {
      name: 'Next.js',
      category: 'js',
      html: [/\/_next\/static\//i],
      selectors: ['#__next', 'script#__NEXT_DATA__'],
      implies: ['React']
    },
    {
      name: 'Vue.js',
      category: 'js',
      html: [/data-v-[a-f0-9]{8}/i, /__VUE__/i, /vue(?:@|\.min)?\.js/i]
    },
    {
      name: 'Nuxt',
      category: 'js',
      html: [/\/_nuxt\//i],
      selectors: ['#__nuxt', '#__NUXT_DATA__'],
      implies: ['Vue.js']
    },
    {
      name: 'Angular',
      category: 'js',
      html: [/angular(?:\.min)?\.js/i],
      selectors: ['[ng-version]', '[ng-app]'],
      version: [{ where: 'html', re: /ng-version="([\d.]+)"/i }]
    },
    {
      name: 'Svelte',
      category: 'js',
      html: [/__svelte/i, /svelte-[a-z0-9]{6}/i]
    },
    {
      name: 'Alpine.js',
      category: 'js',
      html: [/alpinejs/i, /x-data=/i]
    },
    {
      name: 'jQuery',
      category: 'js',
      html: [/jquery(?:[.-]?[\d.]+)?(?:\.min)?\.js/i, /jquery@[\d.]+/i],
      version: [
        { where: 'html', re: /jquery[.-]([\d.]+)(?:\.min)?\.js/i },
        { where: 'html', re: /jquery@([\d.]+)/i },
        { where: 'html', re: /jquery(?:\.min)?\.js[^"'\s>]*?(?:[?&]|&amp;)ver=([\d.]+)/i }
      ]
    },
    {
      name: 'jQuery Migrate',
      category: 'js',
      html: [/jquery-migrate(?:[.-]?[\d.]+)?(?:\.min)?\.js/i],
      version: [
        { where: 'html', re: /jquery-migrate[.-]([\d.]+)/i },
        { where: 'html', re: /jquery-migrate(?:\.min)?\.js[^"'\s>]*?(?:[?&]|&amp;)ver=([\d.]+)/i }
      ]
    },
    {
      name: 'GSAP',
      category: 'js',
      html: [/gsap(?:[.@-][\d.]+)?(?:\.min)?\.js/i],
      version: [
        { where: 'html', re: /gsap@([\d.]+)/i },
        { where: 'html', re: /gsap[.-]([\d.]+)(?:\.min)?\.js/i }
      ]
    },
    {
      name: 'Three.js',
      category: 'js',
      html: [/three(?:[.@-][\d.]+)?(?:\.min)?\.js/i],
      version: [
        { where: 'html', re: /three@([\d.]+)/i },
        { where: 'html', re: /three[.-]r?([\d.]+)(?:\.min)?\.js/i }
      ]
    },
    {
      name: 'core-js',
      category: 'js',
      html: [/core-js/i],
      version: [{ where: 'html', re: /core-js@([\d.]+)/i }]
    },
    {
      name: 'LazySizes',
      category: 'js',
      html: [/lazysizes/i],
      version: [
        { where: 'html', re: /lazysizes@([\d.]+)/i },
        { where: 'html', re: /lazysizes[.-]([\d.]+)/i }
      ]
    },
    {
      name: 'Splide',
      category: 'js',
      html: [/splide/i],
      version: [{ where: 'html', re: /splide@([\d.]+)/i }]
    },
    {
      name: 'Lenis',
      category: 'js',
      html: [/lenis/i],
      version: [{ where: 'html', re: /lenis@([\d.]+)/i }]
    },
    {
      name: 'Bootstrap',
      category: 'js',
      html: [/bootstrap(?:@[\d.]+)?(?:\.min)?\.(?:js|css)/i],
      version: [{ where: 'html', re: /bootstrap@([\d.]+)/i }]
    },
    {
      name: 'Lodash',
      category: 'js',
      html: [/lodash/i],
      version: [{ where: 'html', re: /lodash@([\d.]+)/i }]
    },
    {
      name: 'Moment.js',
      category: 'js',
      html: [/moment(?:@[\d.]+)?(?:\.min)?\.js/i],
      version: [{ where: 'html', re: /moment@([\d.]+)/i }]
    },

    // ---------------------------------------------------------------- WordPress Ecosystem
    {
      name: 'Yoast SEO',
      category: 'wp',
      slug: 'wordpress-seo',
      html: [/\/plugins\/wordpress-seo\//i, /yoast/i],
      implies: ['WordPress']
    },
    {
      name: 'Rank Math',
      category: 'wp',
      slug: 'seo-by-rank-math',
      html: [/\/plugins\/seo-by-rank-math\//i, /rank-math/i],
      implies: ['WordPress']
    },
    {
      name: 'WooCommerce',
      category: 'wp',
      slug: 'woocommerce',
      html: [/\/plugins\/woocommerce\//i],
      implies: ['WordPress']
    },
    {
      name: 'Elementor',
      category: 'wp',
      slug: 'elementor',
      html: [/\/plugins\/elementor\//i, /elementor-frontend/i],
      implies: ['WordPress']
    },
    {
      name: 'Smush',
      category: 'wp',
      slug: 'wp-smushit',
      html: [/\/plugins\/wp-smushit\//i, /wp-smush/i],
      implies: ['WordPress']
    },
    {
      name: 'Gravity Forms',
      category: 'wp',
      slug: 'gravityforms',
      html: [/\/plugins\/gravityforms\//i, /gform_/i],
      implies: ['WordPress']
    },
    {
      name: 'Contact Form 7',
      category: 'wp',
      slug: 'contact-form-7',
      html: [/\/plugins\/contact-form-7\//i, /wpcf7/i],
      implies: ['WordPress']
    },
    {
      name: 'Site Kit',
      category: 'wp',
      slug: 'google-site-kit',
      html: [/\/plugins\/google-site-kit\//i, /googlesitekit/i],
      implies: ['WordPress']
    },
    {
      name: 'WP Rocket',
      category: 'wp',
      slug: 'wp-rocket',
      html: [/\/plugins\/wp-rocket\//i, /wp-rocket/i],
      implies: ['WordPress']
    },
    {
      name: 'Wordfence',
      category: 'wp',
      slug: 'wordfence',
      html: [/\/plugins\/wordfence\//i],
      implies: ['WordPress']
    }
  ];

  window.__LENS_TECH_RULES__ = rules;
  window.__LENS_TECH_CATEGORIES__ = categories;
})();
