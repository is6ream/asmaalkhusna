FROM docker.io/library/python@sha256:392307d22300de8b5986851a12d9176dfc0fc073e65bf6523ebd7dcbeb23564e AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/app/src
WORKDIR /app

COPY requirements-linux.lock .
RUN python -m pip install --disable-pip-version-check --no-cache-dir --require-hashes --only-binary=:all: -r requirements-linux.lock \
    && python -m pip check

COPY requirements-identity.lock .
RUN python -m pip install --disable-pip-version-check --no-cache-dir --require-hashes --only-binary=:all: -r requirements-identity.lock \
    && python -m pip check

COPY src/ src/
COPY migrations/ migrations/
COPY alembic.ini .
USER 10001:10001
CMD ["python", "-m", "uvicorn", "zungara.bootstrap.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8080", "--no-access-log", "--no-proxy-headers"]

FROM runtime AS test
USER root
COPY requirements-test.lock .
RUN python -m pip install --disable-pip-version-check --no-cache-dir --require-hashes --only-binary=:all: -r requirements-test.lock \
    && python -m pip check
COPY pyproject.toml .
COPY tests/ tests/
USER 10001:10001
CMD ["python", "-m", "pytest"]
