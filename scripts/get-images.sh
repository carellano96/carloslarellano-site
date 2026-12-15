#!/bin/bash
# Downloads your images off Webflow's CDN into ./images.
# Run once from this folder:  bash get-images.sh
set -e
cd "$(dirname "$0")/.."; mkdir -p images
B="https://cdn.prod.website-files.com/69de8b71b005e4398d7901d9"
get() { # name, file, optional smaller variant
  if [ -n "$3" ] && curl -fsSL "$B/$3" -o "images/$1"; then echo "ok  $1"; return; fi
  curl -fsSL "$B/$2" -o "images/$1" && echo "ok  $1" || echo "FAILED $1"
}
get hero-contractors.png   "69dfbb2ff18483bcd7cc4ac3_Group%201272628316.png" "69dfbb2ff18483bcd7cc4ac3_Group%201272628316-p-1600.png"
get partners-microsite.webp "69e309c36915e01deaa98d93_250321_PartnerMicrosite_Features_PartnershipSupport_CoMarketing.webp" "69e309c36915e01deaa98d93_250321_PartnerMicrosite_Features_PartnershipSupport_CoMarketing-p-800.webp"
get platform-demo.png      "69e308a9c47dfd12ad8e1de9_download.png" "69e308a9c47dfd12ad8e1de9_download-p-800.png"
get global-hiring.png      "69e30956fe33c91c172f444e_Screenshot%202026-04-18%20at%2012.32.10%E2%80%AFAM.png" "69e30956fe33c91c172f444e_Screenshot%202026-04-18%20at%2012.32.10%E2%80%AFAM-p-800.png"
get paid-lp-1.png    "69df90152761ff45c0a0cfaa_screencapture-justworks-lp-justworks-2026-04-15-09_16_41%20copy.png" "69df90152761ff45c0a0cfaa_screencapture-justworks-lp-justworks-2026-04-15-09_16_41%20copy-p-1080.png"
get paid-lp-2.png    "69df9014f4b3acc7af689e5d_screencapture-justworks-lp-justworks-2026-04-15-09_16_41.png" "69df9014f4b3acc7af689e5d_screencapture-justworks-lp-justworks-2026-04-15-09_16_41-p-1080.png"
get contractors-1.png "69df8c69e27271535651957a_domestic%20contractors.png" "69df8c69e27271535651957a_domestic%20contractors-p-1080.png"
get contractors-2.png "69df8bff190a05499b669af2_domestic%20contractors%20copy.png" "69df8bff190a05499b669af2_domestic%20contractors%20copy-p-1080.png"
get nyu-1.png "69df88042761ff45c09efcc0_unnamed%20(8).png"
get nyu-2.png "69df884bde41ba2ce4d0e6ec_unnamed%20(9).png"
echo "Done. Images are in ./images"
