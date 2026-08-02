from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class CustomerPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = ""
    name: str = ""


class MessagePayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = ""
    text: str = ""
    type: str = "text"
    timestamp: str = ""


class HistoryItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    role: str
    content: str


class BusinessRules(BaseModel):
    model_config = ConfigDict(extra="ignore")

    allowCreateOrder: bool = False
    allowDiscountPromise: bool = False
    handoffWhenPhoneDetected: bool = True
    handoffWhenLowConfidence: bool = True
    minConfidence: float = 0.65
    activeOrderWorkflow: bool = False
    activeOrderStatus: Optional[str] = None
    activePosOrderId: Optional[str] = None


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    conversationId: str = ""
    customer: CustomerPayload = Field(default_factory=CustomerPayload)
    channel: str = "website"
    pageId: Optional[str] = None
    message: MessagePayload = Field(default_factory=MessagePayload)
    productContext: List[Dict[str, Any]] = Field(default_factory=list)
    conversationHistory: List[HistoryItem] = Field(default_factory=list)
    businessRules: BusinessRules = Field(default_factory=BusinessRules)


class RetrievedProductDTO(BaseModel):
    model_config = ConfigDict(extra="ignore")

    productCode: str
    name: str
    price: int
    finalPrice: int
    imageUrl: Optional[str] = None
    status: str
    productUrl: Optional[str] = None
    posVariationId: Optional[str] = None
    posProductId: Optional[str] = None
    posWarehouseId: Optional[str] = None
    posVariationInfo: Optional[Dict[str, Any]] = None


class OrderLine(BaseModel):
    model_config = ConfigDict(extra="ignore")

    productCode: str
    quantity: int = 1


class OrderSlots(BaseModel):
    model_config = ConfigDict(extra="ignore")

    isOrderTurn: bool = False
    selectedProductIndex: Optional[int] = None
    selectedProductName: Optional[str] = None
    productCode: Optional[str] = None
    quantity: Optional[int] = None
    items: Optional[List[OrderLine]] = None
    name: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    province: Optional[str] = None
    district: Optional[str] = None
    commune: Optional[str] = None
    confirmation: Optional[str] = None
    wantsChange: bool = False
    needsHuman: bool = False
    confidence: float = 0.0
    reason: Optional[str] = None


class ChatResponseData(BaseModel):
    model_config = ConfigDict(extra="ignore")

    reply: str
    confidence: float = Field(ge=0, le=1)
    handoff: bool
    handoffReason: Optional[str] = None
    tags: List[str] = Field(default_factory=list)
    retrievedProducts: List[RetrievedProductDTO] = Field(default_factory=list)
    orderSlots: Optional[OrderSlots] = None
    debug: Optional[Dict[str, Any]] = None
