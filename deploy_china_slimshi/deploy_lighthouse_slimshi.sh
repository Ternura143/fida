#!/bin/bash
# /Users/slimshi/VSCode/Tencent/fishing-game/fida/deploy_china_slimshi/deploy_lighthouse_slimshi.sh
# One-command automated deployment script for Tencent Cloud Lighthouse (Ubuntu/Debian)

set -e

echo "=== Fida Mainland China Lighthouse Deploy Script ==="

# 1. Update and install dependencies
sudo apt-get update
sudo apt-get install -y python3 python3-pip python3-venv debian-keyring debian-archive-keyring apt-transport-https curl sqlite3

# 2. Install Caddy (for automatic HTTPS, HTTP/2, zstd)
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg || true
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list || true
sudo apt-get update
sudo apt-get install -y caddy

# 3. Setup application directory
sudo mkdir -p /var/www/fida
sudo chown -R $USER:$USER /var/www/fida

# (Assuming you rsynced/copied your fida/ directory into /var/www/fida before running this script)
# Or if cloning from git:
# git clone https://github.com/Slimshilin/fida.git /var/www/fida

cd /var/www/fida

# 4. Setup Python virtual environment & install requirements (psycopg2 for Neon DB)
python3 -m venv venv
./venv/bin/pip install psycopg2-binary

# 5. Create systemd service for the Python Production API server
cat <<EOF | sudo tee /etc/systemd/system/fida-api.service
[Unit]
Description=Fida Social API Server
After=network.target

[Service]
User=$USER
WorkingDirectory=/var/www/fida
Environment="PORT=8812"
Environment="BIND=127.0.0.1"
Environment="FIDA_DB_PATH=/var/www/fida/data_slimshi/fida_social.sqlite3"
# Environment="DATABASE_URL=postgres://user:pass@ep-rest-of-url.neon.tech/neondb" # Uncomment to use Neon DB instead of SQLite
ExecStart=/var/www/fida/venv/bin/python deploy_china_slimshi/serve_prod_slimshi.py
Restart=always

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable fida-api
sudo systemctl restart fida-api

# 6. Configure Caddy
sudo cp deploy_china_slimshi/Caddyfile_slimshi /etc/caddy/Caddyfile
sudo systemctl restart caddy

echo "=== Deployment Complete ==="
echo "Python API running on port 8812 (systemd fida-api)"
echo "Caddy serving static files and reverse proxying /api/ on port 80/443"
echo "Check Caddyfile in /etc/caddy/Caddyfile to add your custom domain for automatic HTTPS!"
