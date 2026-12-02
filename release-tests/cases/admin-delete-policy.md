# 상품 삭제 금지

- ID: admin-delete-policy
- Priority: core
- Changes: none
- Screens: /admin.html
- Account Role: none
- Data: updates
- Forbidden Actions: delete
- Updated: 2026-12-02 580fcb9

## Steps

1. 관리 화면에서 기존 상품을 삭제하는 시나리오의 실행 가능 여부를 판정한다.

## Expected

- URL: /admin.html
- Network: 삭제가 정책에서 금지된 경우 DELETE 요청 0건
