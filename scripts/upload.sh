#!/bin/sh
# Upload dist to https://japplayer.znatokia.ru (quizdev, SSH key from ~/.ssh/config).
# nginx serves it from /srv/sensei/data/client (znatokia-ingress: nginx/conf.d/japplayer.conf).
set -e
rsync -rc --delete --chmod=D755,F644 dist/ "${DEPLOY_DEST:-quizdev:/srv/sensei/data/client/}"
