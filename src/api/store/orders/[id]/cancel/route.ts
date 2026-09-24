import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { cancelOrderWorkflow } from "@medusajs/core-flows"
import { Modules } from "@medusajs/framework/utils"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const customerId = (req as any).auth_context?.actor_id

  if (!customerId) {
    return res.status(401).json({ message: "Authentication required to cancel an order." })
  }

  const orderId = req.params.id

  if (!orderId) {
    return res.status(400).json({ message: "Order ID is required" })
  }

  try {
    const orderModuleService = req.scope.resolve(Modules.ORDER)
    const order = await orderModuleService.retrieveOrder(orderId, {
      relations: ["items", "summary", "fulfillments"],
    })

    // Return 404 if order does not exist or does not belong to the authenticated customer
    // to prevent leaking the existence of other customers' orders
    if (!order || order.customer_id !== customerId) {
      return res.status(404).json({ message: "Order not found" })
    }

    if (order.status === "canceled" || (order as any).canceled_at) {
      return res.status(400).json({ message: "Order is already canceled" })
    }

    if (order.status === "completed") {
      return res.status(400).json({
        message: "Completed orders cannot be canceled. Please contact concierge support.",
      })
    }

    // If order has fulfillments that are not canceled, prevent self-cancellation
    const activeFulfillments = ((order as any).fulfillments || []).filter((f: any) => !f.canceled_at)
    if (activeFulfillments.length > 0) {
      return res.status(400).json({
        message:
          "This order has already been dispatched with our courier and cannot be self-canceled. Please contact concierge support.",
      })
    }

    await cancelOrderWorkflow(req.scope).run({
      input: {
        order_id: orderId,
        canceled_by: customerId,
      },
    })

    const updatedOrder = await orderModuleService.retrieveOrder(orderId, {
      relations: ["items", "summary"],
    })

    return res.status(200).json({
      order: updatedOrder,
      message: "Order has been successfully canceled and watch inventory has been released.",
    })
  } catch (error: any) {
    console.error(`[CancelOrderRoute] Error canceling order ${orderId}:`, error)
    return res.status(500).json({
      message: error?.message || "Failed to cancel order",
    })
  }
}
