# Consolidated schema imports
from app.schemas.settings import (
    SystemSettingsResponse,
    GoogleSheetConfigurationResponse,
    GoogleSheetConfigurationUpdate
)
from app.schemas.queue import (
    QueueItemResponse,
    WorkerTaskResponse,
    WorkerTaskBatchResponse
)
from app.schemas.logs import (
    WorkerLogReportRequest,
    LogResponse,
    LogHistoryResponse
)
from app.schemas.history import QueueGenerationHistoryResponse
from app.schemas.statistics import DashboardSummaryResponse
from app.schemas.campaign import CampaignCreate, CampaignUpdate, CampaignResponse, CampaignSummaryResponse
