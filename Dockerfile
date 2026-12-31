FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core fonts-noto-core && rm -rf /var/lib/apt/lists/*
WORKDIR /studio
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m editor && mkdir /data && chown editor /data
COPY database database
COPY *.js *.css lift.mp3 index.html projects.html speaker-check.html cutframe.py indexing.py voices.py farm.py intelligence.py server.py ./
ENV CUTFRAME_HOME=/data BIND_ADDRESS=0.0.0.0 PYTHONDONTWRITEBYTECODE=1
USER editor
CMD ["python","server.py"]
