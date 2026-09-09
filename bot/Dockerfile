# Production Dockerfile for 24/7 Headless Browser Automation
FROM mcr.microsoft.com/playwright/python:v1.44.0-jammy

# Set non-interactive and unbuffered outputs for real-time Docker logging
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    DEBIAN_FRONTEND=noninteractive

WORKDIR /app

# Install Python requirements
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Ensure Chromium browser dependencies are fully up to date
RUN playwright install chromium

# Copy application source code
COPY . .

# Create required runtime directories for data persistence and logs
RUN mkdir -p /app/data /app/data/screenshots /app/logs /app/browser_data

EXPOSE 8000

# Run with non-root privileges or container default
CMD ["python", "main.py"]
