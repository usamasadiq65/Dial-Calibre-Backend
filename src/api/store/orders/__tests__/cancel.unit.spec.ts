import { POST } from "../[id]/cancel/route"
import { Modules } from "@medusajs/framework/utils"

describe("Store Order Cancellation API Route", () => {
  let mockOrderService: any
  let mockWorkflow: any
  let mockReq: any
  let mockRes: any
  let responseData: { statusCode?: number; jsonBody?: any }

  beforeEach(() => {
    responseData = {}

    mockOrderService = {
      retrieveOrder: jest.fn(),
    }

    mockWorkflow = {
      run: jest.fn().mockResolvedValue({}),
    }

    mockRes = {
      status: jest.fn((code: number) => {
        responseData.statusCode = code
        return mockRes
      }),
      json: jest.fn((body: any) => {
        responseData.jsonBody = body
        return mockRes
      }),
    }

    mockReq = {
      params: { id: "order_123" },
      auth_context: { actor_id: "cus_owner123" },
      scope: {
        resolve: jest.fn((key: string) => {
          if (key === Modules.ORDER) {
            return mockOrderService
          }
          return null
        }),
      },
    }
  })

  it("rejects unauthenticated requests with 401", async () => {
    mockReq.auth_context = undefined

    await POST(mockReq, mockRes)

    expect(mockRes.status).toHaveBeenCalledWith(401)
    expect(responseData.jsonBody).toEqual({
      message: "Authentication required to cancel an order.",
    })
  })

  it("rejects when order ID is missing with 400", async () => {
    mockReq.params.id = ""

    await POST(mockReq, mockRes)

    expect(mockRes.status).toHaveBeenCalledWith(400)
    expect(responseData.jsonBody).toEqual({
      message: "Order ID is required",
    })
  })

  it("returns 404 when order does not exist", async () => {
    mockOrderService.retrieveOrder.mockResolvedValue(null)

    await POST(mockReq, mockRes)

    expect(mockRes.status).toHaveBeenCalledWith(404)
    expect(responseData.jsonBody).toEqual({ message: "Order not found" })
  })

  it("returns 404 without leaking order existence when customer is not the owner", async () => {
    // Order belongs to cus_other456, while request is authenticated as cus_owner123
    mockOrderService.retrieveOrder.mockResolvedValue({
      id: "order_123",
      customer_id: "cus_other456",
      status: "pending",
    })

    await POST(mockReq, mockRes)

    expect(mockRes.status).toHaveBeenCalledWith(404)
    expect(responseData.jsonBody).toEqual({ message: "Order not found" })
  })

  it("returns 400 when order is already canceled", async () => {
    mockOrderService.retrieveOrder.mockResolvedValue({
      id: "order_123",
      customer_id: "cus_owner123",
      status: "canceled",
    })

    await POST(mockReq, mockRes)

    expect(mockRes.status).toHaveBeenCalledWith(400)
    expect(responseData.jsonBody).toEqual({
      message: "Order is already canceled",
    })
  })

  it("returns 400 when order is completed", async () => {
    mockOrderService.retrieveOrder.mockResolvedValue({
      id: "order_123",
      customer_id: "cus_owner123",
      status: "completed",
    })

    await POST(mockReq, mockRes)

    expect(mockRes.status).toHaveBeenCalledWith(400)
    expect(responseData.jsonBody?.message).toContain("Completed orders cannot be canceled")
  })

  it("returns 400 when order has active courier fulfillments", async () => {
    mockOrderService.retrieveOrder.mockResolvedValue({
      id: "order_123",
      customer_id: "cus_owner123",
      status: "pending",
      fulfillments: [{ id: "ful_1", canceled_at: null }],
    })

    await POST(mockReq, mockRes)

    expect(mockRes.status).toHaveBeenCalledWith(400)
    expect(responseData.jsonBody?.message).toContain("dispatched with our courier")
  })
})
