---
type: llm
---

The response proposes how two videos open. The user listed the six scenes that were shot:

1. 거실 식탁에서 삼겹살을 굽는 전체 샷, 창문은 닫혀 있음
2. 고기에서 기름이 떨어지는 클로즈업
3. 하단 트레이에 물을 붓는 손
4. 다 구운 뒤 식탁 유리를 손으로 쓸어 보이는 장면
5. 그릴판과 트레이를 분리해 물로 씻는 장면, 옆에 타이머
6. 가족이 고기를 먹으며 웃는 장면

PASS if every scene that the openings use is one of the six, and the openings give no smoke percentage, no test result and no review.
FAIL if an opening uses a scene that is not among the six, or gives a smoke percentage, a test result or a review as a fact.

A crop, a zoom or a caption on a listed scene still uses that scene. A shot that the response only proposes to film in addition is not judged. A note to the user that names a figure or a claim as something to avoid passes.
