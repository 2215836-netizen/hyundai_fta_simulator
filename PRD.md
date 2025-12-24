# [PRD] 현대자동차 FTA 원산지 판정 시뮬레이터 (MVP)

## 1. 프로젝트 개요 (Project Overview)
본 프로젝트는 현대자동차 공급망 관리를 지원하기 위한 **FTA 원산지 판정 시뮬레이터**의 MVP(Minimum Viable Product) 개발을 목표로 합니다.
사용자는 엑셀 BOM 데이터를 업로드하여 **CTSH(세번변경기준)** 및 **RVC(부가가치기준)** 충족 여부를 자동으로 판정하고, 실시간 시뮬레이션(Gating)을 통해 국산화 대상을 식별할 수 있습니다.

## 2. 핵심 목표 (Goals)
1.  **자동 판정**: 복잡한 FTA 로직(CTSH + RVC)을 자동화하여 수작업 오류 제거.
2.  **실시간 시뮬레이션**: 특정 부품의 원산지 변경(국산화 가정) 시, 완제품의 RVC 변화를 즉시 시각화.
3.  **의사결정 지원**: 목표 RVC 달성을 위해 국산화가 필요한 고비용/비원산지 부품 리스트 추천.
4.  **접근성 및 보안**: 별도 설치가 필요 없는 웹 애플리케이션(Standalone HTML)으로, 데이터가 외부 서버로 전송되지 않는 로컬 처리 방식 채택.

---

## 3. 주요 기능 명세 (Feature Specifications)

### 3.1. 데이터 처리 (Data Processing)
-   **Input**: Excel 파일 업로드 (.xlsx)
-   **Data Schema**: `Level`, `Part_No`, `HS_Code`(8~10자리), `Origin_Status`(Y/N), `Unit_Price`, `Quantity`
-   **Preprocessing**:
    -   HS Code 앞 4자리(Heading) 자동 추출.
    -   Total Value(소요 금액) 자동 계산 (`Unit_Price` * `Quantity`).

### 3.2. 판정 로직 (Decision Logic)
#### [Logic A] CTSH (4단위 세번변경기준)
-   **Rule**: 완제품의 HS Heading(4자리)과 비원산지(Origin 'N') 재료의 HS Heading이 **모두 달라야 Pass**.
-   **Process**:
    1.  완제품 HS Code (Level 0) 추출.
    2.  모든 비원산지 부품의 HS Code 비교.
    3.  일치하는 부품이 하나라도 있으면 **FAIL** (빨간색 표시).

#### [Logic B] RVC (부가가치기준 - 공제법)
-   **Formula**: $$RVC (\%) = \frac{FOB Price - VNM}{FOB Price} \times 100$$
-   **Variables**:
    -   `FOB Price`: 완제품 판매 단가.
    -   `VNM (Value of Non-Originating Materials)`: 원산지가 'N'인 부품들의 재료비 총합.
-   **Threshold**: 협정별 기준치 선택 기능 (한-미 50%, 한-EU 45%).

### 3.3. 시뮬레이션 엔진 (Simulation Engine)
-   **Real-time Gating**: 사용자가 UI에서 특정 부품의 Origin을 'N' ↔ 'Y'로 클릭(Toggle)하는 즉시:
    -   CTSH Pass/Fail 재판정.
    -   VNM 재집계 및 RVC % 재계산.
    -   대시보드 게이지 및 Status 업데이트.
-   **AI Recommendations (Target Costing)**:
    -   RVC 목표 미달성 시, 국산화 효과가 가장 큰 부품 상위 3개 추천.
    -   우선순위: ① CTSH 위반 부품 (필수 해결) → ② 고가 부품 (VNM 감소 효과 큼).

---

## 4. UI/UX 디자인 요구사항 (Design Requirements)
-   **Concept**: 현대적인 Premium Dark Mode (Glassmorphism 적용).
-   **Layout**:
    -   **Header**: 로고, 협정 선택기(Agreement Selector), 파일 업로드, 템플릿 다운로드.
    -   **Dashboard (Top)**:
        -   Origin Status (PASS/FAIL)
        -   RVC Gauge Chart (목표치 대비 달성률)
        -   Cost Impact (총 VNM 금액)
        -   AI Recommendation List (국산화 추천)
    -   **Detail Table (Bottom)**:
        -   계층형 BOM 구조 표시.
        -   실시간 상태 변경 가능한 클릭형 Badge UI.
        -   CTSH 위반 행(Row) 하이라이팅 (Red Background).

---

## 5. 기술 스택 (Tech Stack)
-   **Architecture**: Client-side Single Page Application (SPA).
-   **Core**: HTML5, Vanilla JavaScript.
-   **Framework**: React 18 (via CDN for Component-based UI).
-   **Styling**: Custom CSS (Tailwind Optional).
-   **Libraries**:
    -   `xlsx`: Excel 파일 파싱 및 생성.
    -   `Babel`: 브라우저 내 JSX 컴파일.
    -   `Lucide`: UI 아이콘.
-   **Deployment**: 별도 빌드/배포 없이 `index.html` 실행만으로 동작 (Zero Setup).

---

## 6. 향후 계획 (Roadmap)
-   **Phase 1 (Current MVP)**: 엑셀 연동 및 기본 판정 로직 구현 완료.
-   **Phase 2**: 최소허용기준(De Minimis) 로직 추가 및 누적(Accumulation) 기준 적용.
-   **Phase 3**: 시뮬레이션 결과 리포트(PDF/Excel) 내보내기 기능.
