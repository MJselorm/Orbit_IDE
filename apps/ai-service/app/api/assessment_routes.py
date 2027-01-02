from __future__ import annotations
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.dependencies import current_user_dependency, get_db, require_host, require_participant
from app.core.config import Settings
from app.database.models import Assessment, AssessmentParticipant, User
from app.schemas.assessments import AssessmentCreate, AssessmentView, JoinAssessment, ProfileUpdate, UserView

def create_assessment_router(settings: Settings) -> APIRouter:
    router = APIRouter(prefix="/api/v1", tags=["assessments"])
    current_user = current_user_dependency(settings)
    @router.get("/me", response_model=UserView)
    def me(user: User = Depends(current_user)): return user
    @router.patch("/me", response_model=UserView)
    def update_me(body: ProfileUpdate, db: Session = Depends(get_db), user: User = Depends(current_user)):
        if body.full_name is not None: user.full_name = body.full_name
        if body.avatar_url is not None: user.avatar_url = body.avatar_url
        db.commit(); db.refresh(user); return user
    @router.post("/assessments", response_model=AssessmentView, status_code=status.HTTP_201_CREATED)
    def create_assessment(body: AssessmentCreate, db: Session = Depends(get_db), user: User = Depends(current_user)):
        assessment = Assessment(id=str(uuid4()), host_id=user.id, title=body.title, description=body.description, room_code=body.room_code.upper())
        db.add(assessment)
        try: db.commit()
        except IntegrityError as error: db.rollback(); raise HTTPException(status.HTTP_409_CONFLICT, detail={"code":"ROOM_CODE_TAKEN", "message":"Room code already exists."}) from error
        db.refresh(assessment); return assessment
    @router.post("/assessments/join", response_model=AssessmentView)
    def join(body: JoinAssessment, db: Session = Depends(get_db), user: User = Depends(current_user)):
        assessment = db.query(Assessment).filter_by(room_code=body.room_code.upper()).first()
        if assessment is None: raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code":"ROOM_NOT_FOUND", "message":"No assessment has that room code."})
        if assessment.host_id != user.id:
            participant = db.query(AssessmentParticipant).filter_by(assessment_id=assessment.id, user_id=user.id).first()
            if participant is None: db.add(AssessmentParticipant(id=str(uuid4()), assessment_id=assessment.id, user_id=user.id))
            else: participant.status = "joined"
            db.commit()
        return assessment
    @router.get("/assessments/{assessment_id}", response_model=AssessmentView)
    def get_assessment(assessment_id: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
        assessment = db.get(Assessment, assessment_id)
        if assessment is None: raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code":"ASSESSMENT_NOT_FOUND", "message":"Assessment not found."})
        return require_participant(assessment, user, db)
    @router.get("/assessments/{assessment_id}/participants", response_model=list[UserView])
    def participants(assessment_id: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
        assessment = db.get(Assessment, assessment_id)
        if assessment is None: raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code":"ASSESSMENT_NOT_FOUND", "message":"Assessment not found."})
        require_host(assessment, user)
        return [entry.user for entry in assessment.participants]
    @router.get("/admin/users", response_model=list[UserView])
    def list_users(db: Session = Depends(get_db), user: User = Depends(current_user)):
        if not user.is_admin: raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code":"ADMIN_REQUIRED", "message":"Administrator permission is required."})
        return db.query(User).order_by(User.created_at.desc()).all()
    return router
