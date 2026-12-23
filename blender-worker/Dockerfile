FROM python:3.12-slim
ENV DEBIAN_FRONTEND=noninteractive PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HOME=/tmp BLENDER_USER_CONFIG=/tmp/blender-config
RUN apt-get update && apt-get install -y --no-install-recommends blender \
    && rm -rf /var/lib/apt/lists/* && useradd --create-home --uid 10001 worker
WORKDIR /opt/omini-worker
COPY --chown=worker:worker process_glb.py blender_process.py ./
USER worker
ENTRYPOINT ["python", "/opt/omini-worker/process_glb.py"]
