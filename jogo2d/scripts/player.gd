extends CharacterBody2D

const SPEED := 230.0
const JUMP_VELOCITY := -440.0
const GRAVITY := 1100.0

func _physics_process(delta: float) -> void:
	if not is_on_floor():
		velocity.y += GRAVITY * delta
	var axis := Input.get_axis("move_left", "move_right")
	if abs(axis) < 0.05:
		axis = Input.get_axis("touch_left", "touch_right")
	velocity.x = move_toward(velocity.x, axis * SPEED, 1200.0 * delta)
	if Input.is_action_just_pressed("jump") or Input.is_action_just_pressed("touch_jump"):
		if is_on_floor():
			velocity.y = JUMP_VELOCITY
	move_and_slide()
