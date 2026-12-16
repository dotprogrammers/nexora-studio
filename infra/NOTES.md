# Nexora Studio

studio.cuteadmoa.site uses a dedicated nginx vhost, a private PHP 8.5 FPM pool on 127.0.0.1:8456, a PostgreSQL database and role named nexora, and an isolated application user. No shared service restarts. Only web/dist is public. Public progress is generated from reviewed milestone updates with infra/progress.py. Keep credentials outside Git and project memory.
