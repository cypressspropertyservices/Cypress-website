#!/usr/bin/env bash
# Compress the sample report PDF and make the page thumbnails used on the homepage.
# Needs Ghostscript (gs) and Poppler (pdftoppm):
#   macOS:   brew install ghostscript poppler
#   Ubuntu:  sudo apt install ghostscript poppler-utils
# Usage, from the repository folder:
#   tools/prepare-sample-report.sh "/path/to/Official Inspection Report.pdf"
set -euo pipefail
src="${1:?Give the path to the original report PDF}"
cd "$(dirname "$0")/.."

# /ebook = 150 dpi photos. Internal page links (thumbnail <-> gallery) are kept.
gs -sDEVICE=pdfwrite -dCompatibilityLevel=1.6 -dPDFSETTINGS=/ebook \
   -dDownsampleColorImages=true -dColorImageResolution=150 \
   -dNOPAUSE -dQUIET -dBATCH -sOutputFile=sample-report.pdf "$src"

mkdir -p images/report
for p in 1 2 3 8 10 11; do
  n=$(printf "%02d" "$p")
  pdftoppm -f "$p" -l "$p" -r 70 -jpeg -jpegopt quality=80 -singlefile sample-report.pdf "images/report/page-$n"
done
ls -lh sample-report.pdf images/report/
echo "Cloudflare Pages allows files up to 25 MB: check the PDF size above."
