# Stock Documenso with Cascade Online favicons, logos, dark palette and forced dark mode. Upgrade = bump this tag.
FROM documenso/documenso:v2.21.1
COPY branding/favicon.ico branding/favicon-16x16.png branding/favicon-32x32.png branding/apple-touch-icon.png branding/android-chrome-192x192.png branding/android-chrome-512x512.png /app/apps/remix/build/client/
COPY branding/logo.png /app/apps/remix/build/client/static/logo.png
COPY branding/logo-horizontal-dark.png /app/apps/remix/build/client/static/logo-dark.png
COPY branding/cascade.css /app/apps/remix/build/client/static/cascade.css
COPY branding/patch.sh /tmp/patch.sh
COPY branding/reader.mjs /tmp/reader.mjs
RUN sh /tmp/patch.sh && node /tmp/reader.mjs
