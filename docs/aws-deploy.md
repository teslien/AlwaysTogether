# Deploy LoveBoard on AWS EC2

This app ships as Docker Compose (FastAPI + MySQL). The simplest production path is a single EC2 instance.

## 1. Launch EC2

1. AMI: **Ubuntu 24.04 LTS** (or Amazon Linux 2023)
2. Instance: **t3.small** or larger (MySQL + app)
3. Storage: **20 GB** gp3
4. Security group inbound:
   - **22** — your IP only (SSH)
   - **80** — `0.0.0.0/0` (HTTP)
   - **443** — `0.0.0.0/0` (HTTPS)
   - Do **not** expose MySQL (`3306`) publicly

## 2. Install Docker

SSH in, then:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
# log out and back in so docker group applies
```

## 3. Clone and configure

```bash
git clone <YOUR_REPO_URL> loveboard
cd loveboard
cp .env.example .env
nano .env
```

Set strong values:

```env
SECRET_KEY=<long-random-string>
MYSQL_ROOT_PASSWORD=<strong-password>
MYSQL_PASSWORD=<strong-password>
MYSQL_USER=loveboard
MYSQL_DATABASE=loveboard
CORS_ORIGINS=https://your-domain.com
```

Generate a secret:

```bash
openssl rand -hex 32
```

## 4. Run the stack

```bash
docker compose up --build -d
```

App listens on **:8000**. Check:

```bash
curl http://127.0.0.1:8000/api/health
```

## 5. Put Nginx + HTTPS in front

Point your domain’s A record to the EC2 public IP, then:

```bash
sudo apt-get install -y nginx certbot python3-certbot-nginx
```

`/etc/nginx/sites-available/loveboard`:

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 86400;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/loveboard /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d your-domain.com
```

WebSockets require the `Upgrade` / `Connection` headers above.

## 6. Optional: open only via domain

In `docker-compose.yml`, you can bind the app to localhost only by changing ports to `"127.0.0.1:8000:8000"` so the public only hits Nginx on 80/443.

## 7. Updates

```bash
cd loveboard
git pull
docker compose up --build -d
```

## 8. Hardening checklist

- [ ] Strong `SECRET_KEY` and DB passwords
- [ ] HTTPS via Certbot
- [ ] Security group: no public `3306`
- [ ] Restrict SSH to your IP
- [ ] Regular `docker compose` backups of the `mysql_data` volume
- [ ] Consider Amazon RDS for MySQL if you outgrow single-box

### Backup MySQL volume

```bash
docker compose exec db mysqldump -u loveboard -p loveboard > backup.sql
```

## Alternative: ECS / Elastic Beanstalk

Same Docker image works on ECS Fargate or Elastic Beanstalk Docker platform; point `DATABASE_URL` at **Amazon RDS MySQL** and run only the app container. For the POC, EC2 + Compose is enough.
