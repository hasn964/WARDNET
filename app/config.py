from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')
    DATABASE_URL: str
    JWT_SECRET: str
    TOKEN_MINUTES: int = 60
    UPLOAD_DIR: Path = Path('private_uploads')

    # Twilio Verify (https://www.twilio.com/docs/verify/api). Leave empty to disable real SMS.
    TWILIO_ACCOUNT_SID: str = ''
    TWILIO_AUTH_TOKEN: str = ''
    TWILIO_VERIFY_SERVICE_SID: str = ''   # starts with "VA"
    # Development only: no SMS is sent and the code is always DEV_OTP_CODE. Never enable in production.
    OTP_DEV_MODE: bool = False
    DEV_OTP_CODE: str = '123456'
    PHONE_TOKEN_MINUTES: int = 15         # how long a verified phone may be used to register

    @property
    def twilio_ready(self) -> bool:
        return bool(self.TWILIO_ACCOUNT_SID and self.TWILIO_AUTH_TOKEN and self.TWILIO_VERIFY_SERVICE_SID)

    def validate_security(self):
        if len(self.JWT_SECRET) < 32 or self.JWT_SECRET.startswith('replace_with_'):
            raise RuntimeError('Set JWT_SECRET to a random value of at least 32 characters in .env')

settings = Settings()
settings.validate_security()
